import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JWT } from 'google-auth-library';

type Primitive = string | number | boolean | null | undefined;

@Injectable()
export class GoogleSheetsService {
  private readonly logger = new Logger(GoogleSheetsService.name);
  private readonly scopes = ['https://www.googleapis.com/auth/spreadsheets'];

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    return !!(this.clientEmail() && this.privateKey());
  }

  /**
   * Appends one row aligned to row-1 headers. Uses RAW input so ISO timestamps and `0x…`
   * hashes are not parsed as dates/times by Sheets (USER_ENTERED splits on `:` and breaks columns).
   */
  async appendByHeader(
    spreadsheetIdOrUrl: string,
    sheetName: string,
    row: Record<string, Primitive>,
  ): Promise<{ ok: boolean; updatedRange?: string }> {
    if (!this.isConfigured()) {
      this.logger.warn(
        'Google Sheets not configured. Set GOOGLE_SHEETS_CLIENT_EMAIL and GOOGLE_SHEETS_PRIVATE_KEY.',
      );
      return { ok: false };
    }

    const spreadsheetId = this.extractSpreadsheetId(spreadsheetIdOrUrl);
    const headers = await this.fetchHeaders(spreadsheetId, sheetName);
    if (!headers.length) {
      throw new Error(`Sheet "${sheetName}" has no header row (row 1).`);
    }

    const rowByKey = new Map<string, Primitive>();
    for (const [k, v] of Object.entries(row)) {
      rowByKey.set(this.norm(k), v);
    }

    const values = headers.map((h) => {
      const val = rowByKey.get(this.norm(h));
      if (val === null || val === undefined) return '';
      return typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean'
        ? String(val)
        : '';
    });

    const accessToken = await this.getAccessToken();
    const range = `${sheetName}!A1`;
    const endpoint =
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}` +
      `/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: [values],
      }),
    });

    if (!res.ok) {
      const t = await res.text().catch(() => '');
      throw new Error(`Google Sheets append failed (${res.status}): ${t.slice(0, 700)}`);
    }

    const payload = (await res.json().catch(() => ({}))) as {
      updates?: { updatedRange?: string };
    };
    return { ok: true, updatedRange: payload?.updates?.updatedRange };
  }

  private async fetchHeaders(spreadsheetId: string, sheetName: string): Promise<string[]> {
    const accessToken = await this.getAccessToken();
    const range = `${sheetName}!1:1`;
    const endpoint =
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}` +
      `/values/${encodeURIComponent(range)}`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      throw new Error(`Google Sheets read headers failed (${res.status}): ${t.slice(0, 700)}`);
    }
    const payload = (await res.json()) as { values?: string[][] };
    const headers = payload.values?.[0] || [];
    return headers.map((h) => String(h || '').trim()).filter((h) => h.length > 0);
  }

  private norm(input: string): string {
    return String(input || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_');
  }

  private extractSpreadsheetId(input: string): string {
    const raw = String(input || '').trim();
    const m = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return m?.[1] || raw;
  }

  private clientEmail(): string {
    return (this.configService.get<string>('googleSheets.clientEmail') || '').trim();
  }

  private privateKey(): string {
    return (
      this.configService.get<string>('googleSheets.privateKey') ||
      this.configService.get<string>('GOOGLE_SHEETS_PRIVATE_KEY') ||
      ''
    )
      .replace(/\\n/g, '\n')
      .trim();
  }

  private async getAccessToken(): Promise<string> {
    const jwt = new JWT({
      email: this.clientEmail(),
      key: this.privateKey(),
      scopes: this.scopes,
    });
    const tokenResp = await jwt.getAccessToken();
    const token = typeof tokenResp === 'string' ? tokenResp : tokenResp?.token;
    if (!token) {
      throw new Error('Could not fetch Google Sheets access token.');
    }
    return token;
  }
}
