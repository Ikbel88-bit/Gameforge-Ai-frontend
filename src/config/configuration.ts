export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  /** Bind address. Use 0.0.0.0 so phones on the same Wi‑Fi can reach the API (Flutter physical device). */
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  
  database: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/gameforge',
  },
  redis: {
    url: (process.env.REDIS_URL || '').trim(),
  },

  /** When true (default), creates admin@example.com / admin123! if missing. Set SEED_DEFAULT_ADMIN=false in production. */
  seedDefaultAdmin: process.env.SEED_DEFAULT_ADMIN !== 'false',
  
  jwt: {
    secret: process.env.JWT_SECRET || 'your-super-secret-jwt-key',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    rememberMeExpiresIn: process.env.JWT_REMEMBER_ME_EXPIRES_IN || '30d',
  },

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackUrl: process.env.GOOGLE_CALLBACK_URL,
  },

  googleSheets: {
    clientEmail: process.env.GOOGLE_SHEETS_CLIENT_EMAIL || '',
    privateKey: process.env.GOOGLE_SHEETS_PRIVATE_KEY || '',
  },

  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
  },

  ollama: {
    baseUrl: process.env.OLLAMA_BASE_URL,
    model: process.env.OLLAMA_MODEL,
  },

  email: {
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT || '587', 10),
    secure: process.env.EMAIL_SECURE === 'true',
    user: process.env.EMAIL_USER || '',
    pass: process.env.EMAIL_PASS || '',
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  },

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    avatarFolder: process.env.CLOUDINARY_AVATAR_FOLDER || 'gameforge/avatars',
  },

  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
    apiVersion: process.env.STRIPE_API_VERSION,
    currency: process.env.STRIPE_CURRENCY || 'usd',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    successUrl: process.env.STRIPE_SUCCESS_URL,
    cancelUrl: process.env.STRIPE_CANCEL_URL,
    portalReturnUrl: process.env.STRIPE_PORTAL_RETURN_URL,
    /** Optional: POST JSON after Stripe events (e.g. n8n → Sheets). Includes `purchaseSheet` { userId, productId, oldPriceCents, newPriceCents, billingId }. Separate from N8N_PROOF_OF_PLAY_WEBHOOK_URL. */
    purchaseLogWebhookUrl: (process.env.STRIPE_PURCHASE_LOG_WEBHOOK_URL || '').trim(),
    connectEnabled: process.env.STRIPE_CONNECT_ENABLED === 'true',
    platformCommissionPercentage: process.env.PLATFORM_COMMISSION_PERCENTAGE
      ? parseFloat(process.env.PLATFORM_COMMISSION_PERCENTAGE)
      : undefined,
  },

  storage: {
    local: {
      baseDir: process.env.LOCAL_ASSETS_DIR,
    },
    templates: {
      baseDir: process.env.LOCAL_TEMPLATES_DIR,
    },
    projects: {
      baseDir: process.env.LOCAL_PROJECTS_DIR,
    },
    s3: {
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION || 'auto',
      bucket: process.env.S3_BUCKET,
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      publicBaseUrl: process.env.S3_PUBLIC_BASE_URL,
      signedUrlExpiresSeconds: process.env.S3_SIGNED_URL_EXPIRES_SECONDS
        ? parseInt(process.env.S3_SIGNED_URL_EXPIRES_SECONDS, 10)
        : 300,
    },
  },
  
  api: {
    prefix: process.env.API_PREFIX || 'api/v1',
  },
  
  swagger: {
    title: process.env.SWAGGER_TITLE || 'GameForge API',
    description: process.env.SWAGGER_DESCRIPTION || 'GameForge AI - Game creation platform with AI',
    version: process.env.SWAGGER_VERSION || '1.0',
  },

  /** Server-to-server: n8n and other automations must send header X-Internal-Api-Key */
  internal: {
    apiKey:
      (process.env.INTERNAL_API_KEY || process.env['X-Internal-Api-Key'] || '').trim(),
    n8nProofOfPlayWebhookUrl: process.env.N8N_PROOF_OF_PLAY_WEBHOOK_URL || '',
  },

  proofOfPlay: {
    minPlaytimeSeconds: process.env.PROOF_OF_PLAY_MIN_PLAYTIME_SECONDS
      ? parseInt(process.env.PROOF_OF_PLAY_MIN_PLAYTIME_SECONDS, 10)
      : 3600,
    minForumEngagementScore: process.env.PROOF_OF_PLAY_MIN_FORUM_ENGAGEMENT
      ? parseInt(process.env.PROOF_OF_PLAY_MIN_FORUM_ENGAGEMENT, 10)
      : 25,
    sheet1Url:
      process.env.PROOF_OF_PLAY_SHEET1_URL ||
      'https://docs.google.com/spreadsheets/d/1ZSd2lYqpGBgWJP32g96_LtE1pwXhyeghPOo3db30f1Y/edit?usp=sharing',
    sheet2Url:
      process.env.PROOF_OF_PLAY_SHEET2_URL ||
      'https://docs.google.com/spreadsheets/d/16k-cWTbbf1tPSaA7hUglqIH91gwYXHQx8VuaPBeY3Nw/edit?usp=sharing',
    sheet3Url:
      process.env.PURCHASE_SHEET3_URL ||
      'https://docs.google.com/spreadsheets/d/1AL697iPeAvZER40XhOxLbXzovrp6ijaSsXQOZkizWDM/edit?usp=sharing',
    badgeDiscountSheetUrl: process.env.BADGE_DISCOUNT_SHEET_URL || '',
    badgeDiscountSheetName: process.env.BADGE_DISCOUNT_SHEET_NAME || 'Feuille 1',
    successEmailTo: process.env.PROOF_OF_PLAY_SUCCESS_EMAIL_TO || '',
    failureEmailTo: process.env.PROOF_OF_PLAY_FAILURE_EMAIL_TO || '',
    /** Optional dev fallback wallet when request/user wallet is missing. */
    defaultToWallet: (process.env.PROOF_OF_PLAY_DEFAULT_TO_WALLET || '').trim(),
  },

  badges: {
    rpcUrl: (process.env.BADGES_RPC_URL || process.env.POLYGON_RPC_URL || '').trim(),
    minterPrivateKey: (process.env.BADGES_MINTER_PRIVATE_KEY || '').trim(),
    contractAddress: (process.env.BADGES1155_CONTRACT_ADDRESS || '').trim(),
    explorerTxUrlTemplate:
      process.env.BADGES_EXPLORER_TX_URL_TEMPLATE || 'https://polygonscan.com/tx/{{hash}}',
    /** ERC-1155 id = progressTokenBase + tier.tokenIndex + 1 (four progress tiers). */
    progressTokenBase: process.env.BADGES_PROGRESS_TOKEN_BASE
      ? parseInt(process.env.BADGES_PROGRESS_TOKEN_BASE, 10)
      : 3000,
  },

  /** Sepolia (or any EVM testnet) — optional; see ProofOfPlayLog.sol */
  testnet: {
    rpcUrl: (process.env.SEPOLIA_RPC_URL || process.env.TESTNET_RPC_URL || '').trim(),
    minterPrivateKey: (process.env.PROOF_MINTER_PRIVATE_KEY || '').trim(),
    proofContractAddress: (process.env.PROOF_CONTRACT_ADDRESS || '').trim(),
    chainId: process.env.TESTNET_CHAIN_ID
      ? parseInt(process.env.TESTNET_CHAIN_ID, 10)
      : 11155111,
    explorerTxUrlTemplate:
      process.env.TESTNET_EXPLORER_TX_URL_TEMPLATE ||
      'https://sepolia.etherscan.io/tx/{{hash}}',
  },

  /** Optional: paid template purchases on Sepolia + Google Sheet; see contracts/TemplatePurchaseLog.sol */
  templatePurchaseOnchain: {
    contractAddress: (process.env.TEMPLATE_PURCHASE_CONTRACT_ADDRESS || '').trim(),
    minterPrivateKey: (process.env.TEMPLATE_PURCHASE_MINTER_PRIVATE_KEY || '').trim(),
    sheetUrl: (process.env.TEMPLATE_PURCHASE_SHEET_URL || '').trim(),
    /** Tab name must match the sheet exactly (e.g. Feuille 4). Row 1: userid, date, txhash, linktransaction, templateid, paymentintent */
    sheetName: (process.env.TEMPLATE_PURCHASE_SHEET_NAME || 'Feuille 1').trim(),
  },
});
