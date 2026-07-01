import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type OllamaGeneratedUnityScript = {
  path: string;
  content: string;
};

export type OllamaGeneratedUnityTemplateSpec = {
  name: string;
  description: string;
  category: string;
  tags: string[];
  scripts: OllamaGeneratedUnityScript[];
};

@Injectable()
export class TemplateOllamaService {
  constructor(private readonly configService: ConfigService) {}

  private ollamaBaseUrl(): string {
    const raw = (this.configService.get<string>('ollama.baseUrl') || '').trim();
    return raw || 'http://127.0.0.1:11434';
  }

  private ollamaModel(): string {
    const raw = (this.configService.get<string>('ollama.model') || '').trim();
    return raw || 'qwen2.5:7b';
  }

  private extractJson(text: string): string {
    const raw = (text || '').trim();
    if (!raw) return '';
    const noFences = raw.replace(/```json\s*/gi, '```').replace(/```/g, '').trim();
    if (!noFences) return '';
    const startObj = noFences.indexOf('{');
    if (startObj < 0) return '';

    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = startObj; i < noFences.length; i++) {
      const ch = noFences[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === '{') depth++;
      if (ch === '}') depth--;
      if (depth === 0) return noFences.slice(startObj, i + 1).trim();
    }
    return '';
  }

  private parseJson(text: string): any {
    const extracted = this.extractJson(text) || text;
    try {
      return JSON.parse(extracted);
    } catch {
      const compact = extracted.replace(/,(\s*[}\]])/g, '$1');
      return JSON.parse(compact);
    }
  }

  private sanitizeCSharpFile(content: string): string {
    let s = String(content || '');
    // Remove common markdown code fences that sometimes leak into model output.
    s = s.replace(/```csharp\s*/gi, '').replace(/```/g, '').trim();
    // Normalize line endings.
    s = s.replace(/\r\n/g, '\n').trim();
    return s;
  }

  private bracesLooksBalanced(code: string): boolean {
    const c = String(code || '');
    let open = 0;
    let close = 0;
    for (let i = 0; i < c.length; i++) {
      if (c[i] === '{') open++;
      else if (c[i] === '}') close++;
    }
    // Balanced is a heuristic; good enough for detecting truncation.
    return open > 0 && open === close;
  }

  private safeFallbackScripts(): OllamaGeneratedUnityTemplateSpec['scripts'] {
    return [
      {
        path: 'Assets/Scripts/PlayerController.cs',
        content: `using UnityEngine;
namespace GameForge.Generated {
  public class PlayerController : MonoBehaviour {
    public float moveSpeed = 5f;
    private Rigidbody2D _rb;
    private Vector2 _input;
    private void Awake() { _rb = GetComponent<Rigidbody2D>(); }
    private void Update() {
      _input = new Vector2(Input.GetAxisRaw("Horizontal"), Input.GetAxisRaw("Vertical")).normalized;
    }
    private void FixedUpdate() {
      if (_rb != null) _rb.velocity = _input * moveSpeed;
      else transform.position += (Vector3)(_input * moveSpeed * Time.fixedDeltaTime);
    }
  }
}`,
      },
      {
        path: 'Assets/Scripts/Spawner.cs',
        content: `using UnityEngine;
namespace GameForge.Generated {
  public class Spawner : MonoBehaviour {
    public GameObject prefab;
    public float interval = 2f;
    public float radius = 6f;
    private float _nextTime;
    private void Update() {
      if (prefab == null) return;
      if (Time.time < _nextTime) return;
      _nextTime = Time.time + Mathf.Max(0.2f, interval);
      var p = (Vector2)transform.position + Random.insideUnitCircle * radius;
      Instantiate(prefab, new Vector3(p.x, p.y, 0f), Quaternion.identity);
    }
  }
}`,
      },
      {
        path: 'Assets/Scripts/GameManager.cs',
        content: `using UnityEngine;
namespace GameForge.Generated {
  public class GameManager : MonoBehaviour {
    private void Start() {
      EnsureMainCamera();
      EnsurePlayer();
      EnsureSpawner();
    }
    private void EnsureMainCamera() {
      if (Camera.main != null) return;
      var camGo = new GameObject("Main Camera");
      camGo.tag = "MainCamera";
      var cam = camGo.AddComponent<Camera>();
      cam.orthographic = true;
      cam.transform.position = new Vector3(0, 0, -10);
    }
    private void EnsurePlayer() {
      var player = GameObject.FindWithTag("Player");
      if (player != null) return;
      player = new GameObject("Player");
      player.tag = "Player";
      var rb = player.AddComponent<Rigidbody2D>();
      rb.gravityScale = 0f;
      player.AddComponent<PlayerController>();
    }
    private void EnsureSpawner() {
      var spawner = Object.FindObjectOfType<Spawner>();
      if (spawner != null) return;
      var go = new GameObject("Spawner");
      var s = go.AddComponent<Spawner>();
      s.prefab = BuildEnemyPrefab();
    }
    private GameObject BuildEnemyPrefab() {
      var enemy = new GameObject("Enemy");
      enemy.SetActive(false);
      enemy.AddComponent<Rigidbody2D>().gravityScale = 0f;
      return enemy;
    }
  }
}`,
      },
    ];
  }

  async generateUnity2dTemplateSpec(params: {
    prompt: string;
    notes?: string;
  }): Promise<OllamaGeneratedUnityTemplateSpec> {
    const userPrompt = (params.prompt || '').trim();
    if (!userPrompt) throw new BadRequestException('Prompt is required');

    const prompt =
      `You generate a MINIMAL Unity 2D template code pack.\n` +
      `Return ONLY strict minified JSON with keys:\n` +
      `name (string), description (string), category (string), tags (string[]), scripts (array).\n` +
      `scripts items must have: path (string), content (string).\n` +
      `Required script file names exactly:\n` +
      `- Assets/Scripts/PlayerController.cs\n` +
      `- Assets/Scripts/Spawner.cs\n` +
      `- Assets/Scripts/GameManager.cs\n` +
      `Constraints:\n` +
      `- Unity 2D only.\n` +
      `- Namespace must be GameForge.Generated.\n` +
      `- No external packages.\n` +
      `- Scripts must compile together.\n` +
      `- Use old Input axis Horizontal/Vertical.\n` +
      `User prompt: ${JSON.stringify(userPrompt)}\n` +
      `Notes: ${JSON.stringify(params.notes || '')}\n` +
      `IMPORTANT:\n` +
      `- Output valid JSON only (no markdown).\n` +
      `- Each content must be a complete compilable C# file (must include closing braces).\n` +
      `- Do not truncate outputs.`;

    const res = await fetch(`${this.ollamaBaseUrl()}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: this.ollamaModel(),
        stream: false,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        options: {
          temperature: 0.2,
          // Avoid truncated C# files (common cause of CS1513 } expected).
          num_predict: 4096,
          top_p: 0.9,
        },
      }),
    });

    let data: any;
    try {
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new ServiceUnavailableException(
          `Ollama request failed (${res.status}): ${(text || res.statusText || '').slice(0, 400)}`,
        );
      }
      data = await res.json();
    } catch (err) {
      // Ollama unavailable or invalid JSON response from Ollama. Use fallback template spec.
      return {
        name: 'AI 2D Template (fallback)',
        description: 'Fallback template because Ollama response failed',
        category: 'General',
        tags: ['unity', '2d', 'ai-template'],
        scripts: this.safeFallbackScripts(),
      };
    }

    const outText = String(data?.message?.content || '').trim();
    if (!outText) {
      return {
        name: 'AI 2D Template (fallback)',
        description: 'Fallback template because Ollama returned empty response',
        category: 'General',
        tags: ['unity', '2d', 'ai-template'],
        scripts: this.safeFallbackScripts(),
      };
    }

    let parsed: any;
    try {
      parsed = this.parseJson(outText);
    } catch (parseErr) {
      return {
        name: 'AI 2D Template (fallback)',
        description: 'Fallback template because Ollama returned invalid JSON for template spec',
        category: 'General',
        tags: ['unity', '2d', 'ai-template'],
        scripts: this.safeFallbackScripts(),
      };
    }

    const asShort = (v: any, max: number, fallback: string) => {
      if (typeof v !== 'string') return fallback;
      const s = v.trim();
      if (!s) return fallback;
      return s.slice(0, max);
    };
    const asTags = (v: any) => {
      if (!Array.isArray(v)) return [];
      return v
        .map((x: any) => String(x || '').trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 12);
    };
    const scripts = Array.isArray(parsed?.scripts)
      ? parsed.scripts
          .map((s: any) => ({
            path: String(s?.path || '').replace(/\\/g, '/').trim(),
            content: typeof s?.content === 'string' ? s.content : '',
          }))
          .filter((s: any) => s.path.startsWith('Assets/') && !s.path.includes('..') && typeof s.content === 'string' && s.content.trim().length > 0)
          .map((s: any) => ({
            path: s.path,
            content: this.sanitizeCSharpFile(s.content),
          }))
      : [];

    // Validate required scripts; if anything looks broken/truncated, replace all with safe fallbacks.
    const requiredPaths = ['Assets/Scripts/PlayerController.cs', 'Assets/Scripts/Spawner.cs', 'Assets/Scripts/GameManager.cs'];
    const byPath = new Map<string, string>();
    for (const s of scripts) byPath.set(s.path, s.content);

    let shouldFallback = false;
    for (const rp of requiredPaths) {
      const code = byPath.get(rp) || '';
      if (!code.trim()) {
        shouldFallback = true;
        break;
      }
      if (!code.includes('namespace GameForge.Generated')) {
        shouldFallback = true;
        break;
      }
      if (!this.bracesLooksBalanced(code)) {
        shouldFallback = true;
        break;
      }
    }

    const finalScripts = shouldFallback ? this.safeFallbackScripts() : scripts;

    return {
      name: asShort(parsed?.name, 80, 'AI 2D Template'),
      description: asShort(parsed?.description, 400, userPrompt.slice(0, 400)),
      category: asShort(parsed?.category, 60, 'General'),
      tags: asTags(parsed?.tags).length ? asTags(parsed?.tags) : ['unity', '2d', 'ai-template'],
      scripts: finalScripts,
    };
  }
}

