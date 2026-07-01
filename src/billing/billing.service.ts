import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import Stripe from 'stripe';
import { Model } from 'mongoose';
import { Plan, PlanDocument } from './schemas/plan.schema';
import { Subscription, SubscriptionDocument } from './schemas/subscription.schema';
import { User, UserDocument } from '../users/entities/user.entity';
import { UnityTemplate, UnityTemplateDocument } from '../templates/schemas/unity-template.schema';
import { PurchaseLogEntry, PurchaseLogEntryDocument } from './schemas/purchase-log-entry.schema';
import { TriggerPurchaseLogWebhookDto } from './dto/trigger-purchase-log-webhook.dto';
import { Feuille1Entry, Feuille1EntryDocument } from '../admin/schemas/feuille1-entry.schema';
import { GoogleSheetsService } from '../integrations/google-sheets.service';
import { TemplatesService } from '../templates/templates.service';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private stripe: Stripe;

  constructor(
    private configService: ConfigService,
    private readonly sheets: GoogleSheetsService,
    private readonly templatesService: TemplatesService,
    @InjectModel(Plan.name) private planModel: Model<PlanDocument>,
    @InjectModel(Subscription.name) private subscriptionModel: Model<SubscriptionDocument>,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @InjectModel(UnityTemplate.name) private templateModel: Model<UnityTemplateDocument>,
    @InjectModel(PurchaseLogEntry.name) private purchaseLogEntryModel: Model<PurchaseLogEntryDocument>,
    @InjectModel(Feuille1Entry.name) private feuille1Model: Model<Feuille1EntryDocument>,
  ) {
    const secretKey = this.configService.get<string>('stripe.secretKey');
    if (!secretKey) {
      throw new Error('Missing STRIPE_SECRET_KEY');
    }

    const rawApiVersion = (this.configService.get<string>('stripe.apiVersion') || '').trim();
    const apiVersionCandidate = rawApiVersion && /^\d{4}-\d{2}-\d{2}$/.test(rawApiVersion) ? rawApiVersion : '';
    const apiVersion = (apiVersionCandidate || '2024-06-20') as any;

    this.stripe = new Stripe(secretKey, {
      apiVersion,
    });
  }

  async cancelSubscription(userId: string) {
    const sub = await this.subscriptionModel.findOne({ userId }).lean();
    if (!sub?.stripeSubscriptionId) {
      return { success: true, data: { status: 'inactive' } };
    }

    const updated = await this.stripe.subscriptions.update(sub.stripeSubscriptionId, {
      cancel_at_period_end: true,
      metadata: { userId: String(userId) },
    });

    const currentPeriodEndUnix: number | null = (updated as any)['current_period_end'] ?? null;
    const currentPeriodEnd = currentPeriodEndUnix ? new Date(currentPeriodEndUnix * 1000) : null;

    await this.subscriptionModel.findOneAndUpdate(
      { userId },
      {
        $set: {
          userId,
          stripeCustomerId:
            typeof updated.customer === 'string' ? updated.customer : (updated.customer as any)?.id,
          stripeSubscriptionId: updated.id,
          status: updated.status,
          priceId: updated.items.data[0]?.price?.id || sub.priceId || null,
          currentPeriodEnd,
        },
      },
      { upsert: true, new: true },
    );

    await this.applySubscriptionToUser(
      userId,
      updated.items.data[0]?.price?.id || sub.priceId || null,
      updated.status,
    );

    return {
      success: true,
      data: {
        subscriptionId: updated.id,
        status: updated.status,
        cancelAtPeriodEnd: Boolean((updated as any).cancel_at_period_end),
        currentPeriodEnd,
      },
    };
  }

  async getPlans() {
    const plans = await this.planModel.find().sort({ priceMonthly: 1 }).lean();

    const proPriceId = (process.env.STRIPE_PRICE_PRO || '').trim();
    const enterprisePriceId = (process.env.STRIPE_PRICE_ENTERPRISE || '').trim();

    const source = plans.length
      ? plans
      : ([
          {
            name: 'Free',
            description: 'Get started with core features',
            features: ['Basic generation', 'Community templates', 'Standard support'],
            stripePriceId: '',
            priceMonthly: 0,
            isPopular: false,
          },
          {
            name: 'Pro',
            description: 'More credits and advanced templates',
            features: ['More generations', 'Pro templates', 'Priority support'],
            stripePriceId: proPriceId,
            priceMonthly: 19,
            isPopular: true,
          },
          {
            name: 'Enterprise',
            description: 'Teams, collaboration, and unlimited workflows',
            features: ['Team workspace', 'Enterprise templates', 'SLA support'],
            stripePriceId: enterprisePriceId,
            priceMonthly: 49,
            isPopular: false,
          },
        ] as any[]);

    const normalized = source.map((p: any) => ({
      ...p,
      priceId: p.stripePriceId,
    }));
    return { success: true, data: normalized };
  }

  getStripeConfig() {
    const publishableKey = (this.configService.get<string>('stripe.publishableKey') || '').trim();
    return {
      success: true,
      data: {
        publishableKey,
      },
    };
  }

  async getUserSubscription(userId: string) {
    const sub = await this.subscriptionModel.findOne({ userId }).lean();

    if (!sub) {
      return { success: true, data: { status: 'inactive' } };
    }

    let plan: any = null;
    if (sub.priceId) {
      plan = await this.planModel.findOne({ stripePriceId: sub.priceId }).lean();
      if (plan) {
        plan = {
          ...plan,
          priceId: plan.stripePriceId,
        };
      } else {
        const proPriceId = (process.env.STRIPE_PRICE_PRO || '').trim();
        const enterprisePriceId = (process.env.STRIPE_PRICE_ENTERPRISE || '').trim();

        const normalizedPriceId = String(sub.priceId || '').trim();
        if (normalizedPriceId && normalizedPriceId === proPriceId) {
          plan = {
            name: 'Pro',
            description: 'More credits and advanced templates',
            features: ['More generations', 'Pro templates', 'Priority support'],
            stripePriceId: proPriceId,
            priceId: proPriceId,
            priceMonthly: 19,
            isPopular: true,
          };
        } else if (normalizedPriceId && normalizedPriceId === enterprisePriceId) {
          plan = {
            name: 'Enterprise',
            description: 'Teams, collaboration, and unlimited workflows',
            features: ['Team workspace', 'Enterprise templates', 'SLA support'],
            stripePriceId: enterprisePriceId,
            priceId: enterprisePriceId,
            priceMonthly: 49,
            isPopular: false,
          };
        }
      }
    }

    const amount = plan?.priceMonthly ?? null;

    return {
      success: true,
      data: {
        ...sub,
        plan,
        amount,
      },
    };
  }

  private async getOrCreateCustomer(userId: string, email?: string) {
    const existing = await this.subscriptionModel.findOne({ userId });
    if (existing?.stripeCustomerId) {
      return { customerId: existing.stripeCustomerId, subDoc: existing };
    }

    const user = await this.userModel.findById(userId).lean();
    if (!user) throw new NotFoundException('User not found');

    const customer = await this.stripe.customers.create({
      email: email || user.email,
      metadata: {
        userId: String(userId),
      },
    });

    const subDoc = await this.subscriptionModel.findOneAndUpdate(
      { userId },
      { $set: { userId, stripeCustomerId: customer.id } },
      { upsert: true, new: true },
    );

    return { customerId: customer.id, subDoc };
  }

  async createCheckoutSession(
    userId: string,
    priceIdOrPlanId: { priceId?: string; planId?: string; discountId?: string },
    email?: string,
  ) {
    let priceId = priceIdOrPlanId.priceId;

    if (!priceId && priceIdOrPlanId.planId) {
      const plan = await this.planModel.findById(priceIdOrPlanId.planId).lean();
      if (!plan) throw new NotFoundException('Plan not found');
      priceId = plan.stripePriceId;
    }

    if (!priceId) {
      throw new BadRequestException('priceId or planId is required');
    }

    const { customerId } = await this.getOrCreateCustomer(userId, email);

    const successUrl = this.configService.get<string>('stripe.successUrl');
    const cancelUrl = this.configService.get<string>('stripe.cancelUrl');

    if (!successUrl || !cancelUrl) {
      throw new Error('Missing STRIPE_SUCCESS_URL or STRIPE_CANCEL_URL');
    }

    const discountId = (priceIdOrPlanId.discountId || '').trim();
    const session = await this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      subscription_data: {
        metadata: {
          userId: String(userId),
          priceId: String(priceId),
          ...(discountId ? { discountId } : {}),
        },
      },
      metadata: {
        userId: String(userId),
        priceId: String(priceId),
        productType: 'subscription',
        ...(discountId ? { discountId } : {}),
      },
    });

    if (!session.url) {
      throw new BadRequestException('Stripe did not return a checkout URL');
    }

    return { success: true, data: { url: session.url } };
  }

  async createPortalSession(userId: string, returnUrl?: string) {
    const { customerId } = await this.getOrCreateCustomer(userId);
    const defaultReturnUrl = this.configService.get<string>('stripe.portalReturnUrl');
    const portal = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl || defaultReturnUrl,
    });

    if (!portal.url) {
      throw new BadRequestException('Stripe did not return a portal URL');
    }

    return { success: true, data: { url: portal.url } };
  }

  async createSetupIntent(userId: string, email?: string) {
    const { customerId } = await this.getOrCreateCustomer(userId, email);

    const ephemeralKey = await this.stripe.ephemeralKeys.create(
      { customer: customerId },
      { apiVersion: (this.stripe as any)._api?.version },
    );

    const setupIntent = await this.stripe.setupIntents.create({
      customer: customerId,
      usage: 'off_session',
      metadata: { userId: String(userId) },
    });

    return {
      success: true,
      data: {
        customerId,
        ephemeralKeySecret: ephemeralKey.secret,
        setupIntentClientSecret: setupIntent.client_secret,
        setupIntentId: setupIntent.id,
      },
    };
  }

  async createSubscriptionFromSetupIntent(userId: string, priceId: string, setupIntentId: string) {
    if (!priceId?.trim()) throw new BadRequestException('priceId is required');
    if (!setupIntentId?.trim()) throw new BadRequestException('setupIntentId is required');

    const { customerId } = await this.getOrCreateCustomer(userId);

    const setupIntent = await this.stripe.setupIntents.retrieve(setupIntentId);
    if (!setupIntent) throw new NotFoundException('SetupIntent not found');

    const paymentMethodId =
      typeof setupIntent.payment_method === 'string'
        ? setupIntent.payment_method
        : setupIntent.payment_method?.id;

    if (!paymentMethodId) {
      throw new BadRequestException('SetupIntent has no payment method');
    }

    await this.stripe.paymentMethods.attach(paymentMethodId, { customer: customerId });
    await this.stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });

    const subscription = await this.stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: priceId }],
      payment_settings: { save_default_payment_method: 'on_subscription' },
      metadata: { userId: String(userId) },
      expand: ['latest_invoice.payment_intent'],
    });

    const currentPeriodEndUnix: number | null = (subscription as any)['current_period_end'] ?? null;
    const currentPeriodEnd = currentPeriodEndUnix ? new Date(currentPeriodEndUnix * 1000) : null;

    await this.subscriptionModel.findOneAndUpdate(
      { userId },
      {
        $set: {
          userId,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscription.id,
          status: subscription.status,
          priceId,
          currentPeriodEnd,
        },
      },
      { upsert: true, new: true },
    );

    await this.applySubscriptionToUser(userId, priceId, subscription.status);

    return {
      success: true,
      data: {
        subscriptionId: subscription.id,
        status: subscription.status,
      },
    };
  }

  async createPaymentSheet(userId: string, priceId: string) {
    if (!priceId?.trim()) throw new BadRequestException('priceId is required');

    const { customerId } = await this.getOrCreateCustomer(userId);

    const ephemeralKey = await this.stripe.ephemeralKeys.create(
      { customer: customerId },
      { apiVersion: (this.stripe as any)._api?.version },
    );

    const subscription = await this.stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: priceId }],
      payment_behavior: 'default_incomplete',
      payment_settings: { save_default_payment_method: 'on_subscription' },
      metadata: { userId: String(userId) },
      expand: ['latest_invoice.payment_intent'],
    });

    const paymentIntent = (subscription.latest_invoice as any)?.payment_intent as Stripe.PaymentIntent | undefined;
    const clientSecret = paymentIntent?.client_secret;
    if (!clientSecret) {
      throw new BadRequestException('Stripe did not return a payment intent client secret');
    }

    const currentPeriodEndUnix: number | null = (subscription as any)['current_period_end'] ?? null;
    const currentPeriodEnd = currentPeriodEndUnix ? new Date(currentPeriodEndUnix * 1000) : null;

    await this.subscriptionModel.findOneAndUpdate(
      { userId },
      {
        $set: {
          userId,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscription.id,
          status: subscription.status,
          priceId,
          currentPeriodEnd,
        },
      },
      { upsert: true, new: true },
    );

    return {
      success: true,
      data: {
        customerId,
        ephemeralKeySecret: ephemeralKey.secret,
        paymentIntentClientSecret: clientSecret,
        subscriptionId: subscription.id,
      },
    };
  }

  private async applySubscriptionToUser(userId: string, priceId: string | null, status: string) {
    void userId;
    void priceId;
    void status;
    return;
  }

  /**
   * Normalized row for a second Google Sheet (n8n append): userId, productId (price or template id),
   * oldPriceCents / newPriceCents (same when no discount; differ when Stripe discount or template metadata).
   * billingId: checkout session id (subscription) or payment intent id (template).
   */
  private purchaseSheetFromCheckoutSession(session: Stripe.Checkout.Session) {
    const tot = session.amount_total;
    const sub = session.amount_subtotal;
    const oldC = sub != null ? sub : tot ?? null;
    const newC = tot != null ? tot : sub ?? null;
    return {
      userId: session.metadata?.userId ? String(session.metadata.userId) : null,
      productId: session.metadata?.priceId ? String(session.metadata.priceId) : null,
      oldPriceCents: oldC,
      newPriceCents: newC,
      billingId: session.id,
    };
  }

  private purchaseSheetFromTemplatePaymentIntent(pi: Stripe.PaymentIntent) {
    const md = pi.metadata || {};
    const listRaw = md.priceListCents;
    const chargedRaw = md.priceChargedCents;
    const list = listRaw != null && String(listRaw).trim() !== '' ? parseInt(String(listRaw), 10) : NaN;
    const charged =
      chargedRaw != null && String(chargedRaw).trim() !== '' ? parseInt(String(chargedRaw), 10) : NaN;
    const fallback = pi.amount_received ?? pi.amount;
    const oldC = Number.isFinite(list) ? list : fallback;
    const newC = Number.isFinite(charged) ? charged : fallback;
    const productId = md.templateId ?? md.productId;
    return {
      userId: md.userId ? String(md.userId) : null,
      productId: productId ? String(productId) : null,
      oldPriceCents: oldC,
      newPriceCents: newC,
      billingId: pi.id,
    };
  }

  private toStripeCentsFromDollars(price: number): number {
    const p = typeof price === 'number' ? price : 0;
    if (!Number.isFinite(p) || p <= 0) return 0;
    return Math.round(p * 100);
  }

  private effectiveDiscountPercent(
    user: UserDocument | null,
    override: number | undefined,
  ): number {
    if (override !== undefined && override !== null) {
      return Math.min(100, Math.max(0, Math.floor(override)));
    }
    const raw = user?.scoreDiscountPercent;
    if (raw == null || !Number.isFinite(Number(raw))) return 0;
    return Math.min(100, Math.max(0, Math.floor(Number(raw))));
  }

  private applyDiscountCents(listCents: number, discountPercent: number): number {
    if (discountPercent <= 0 || listCents <= 0) return listCents;
    return Math.max(0, Math.round((listCents * (100 - discountPercent)) / 100));
  }

  /**
   * Flat row for Google Sheets « Feuille 3 » / Webhook1 — snake_case, prices in major units (e.g. USD),
   * derived from Stripe cents in purchaseSheet.
   */
  private sheetFeuille3FromPurchaseSheet(
    ps: Record<string, unknown> | undefined,
  ): Record<string, string | number> | null {
    if (!ps || typeof ps !== 'object') return null;
    const oldRaw = ps.oldPriceCents;
    const newRaw = ps.newPriceCents;
    const oldC =
      typeof oldRaw === 'number' && Number.isFinite(oldRaw)
        ? Math.round(oldRaw)
        : parseInt(String(oldRaw ?? 0), 10) || 0;
    const newC =
      typeof newRaw === 'number' && Number.isFinite(newRaw)
        ? Math.round(newRaw)
        : parseInt(String(newRaw ?? 0), 10) || 0;
    return {
      user_id: ps.userId != null ? String(ps.userId) : '',
      product_id: ps.productId != null ? String(ps.productId) : '',
      old_price: oldC / 100,
      new_price: newC / 100,
      billing_id: ps.billingId != null ? String(ps.billingId) : '',
    };
  }

  /**
   * Swagger / QA: build the same JSON as Stripe-driven purchase log and POST to STRIPE_PURCHASE_LOG_WEBHOOK_URL.
   * Does not charge Stripe or write purchases to DB. Discount: user.scoreDiscountPercent or discountPercentOverride.
   */
  async triggerPurchaseLogWebhookTest(userId: string, dto: TriggerPurchaseLogWebhookDto) {
    const url = (this.configService.get<string>('stripe.purchaseLogWebhookUrl') || '').trim();
    if (!url) {
      throw new ServiceUnavailableException(
        'STRIPE_PURCHASE_LOG_WEBHOOK_URL is not set — add it to .env to forward to n8n.',
      );
    }

    const user = await this.userModel.findById(userId).lean();
    if (!user) throw new NotFoundException('User not found');

    const discountPct = this.effectiveDiscountPercent(user as UserDocument, dto.discountPercentOverride);
    const currency = (this.configService.get<string>('stripe.currency') || 'usd').toLowerCase();

    if (dto.purchaseType === 'template') {
      const t = await this.templateModel.findById(dto.productId).lean();
      if (!t) throw new NotFoundException('Template not found');
      if (!t.isPublic) throw new ForbiddenException('Template is not public');

      let listCents: number;
      if (dto.listPriceCentsOverride !== undefined && dto.listPriceCentsOverride !== null) {
        listCents = Math.max(0, Math.floor(dto.listPriceCentsOverride));
      } else {
        const price = typeof (t as any).price === 'number' ? (t as any).price : 0;
        listCents = this.toStripeCentsFromDollars(price);
      }

      const chargedCents = this.applyDiscountCents(listCents, discountPct);
      const discountApplied = discountPct > 0 && chargedCents !== listCents;
      const billingId = `pi_swagger_test_${Date.now()}`;
      const discountId = discountApplied ? `score-${userId}` : null;

      const purchaseSheet = {
        userId: String(userId),
        productId: String(dto.productId),
        oldPriceCents: listCents,
        newPriceCents: chargedCents,
        billingId,
      };

      const payload: Record<string, unknown> = {
        eventType: 'payment_intent.succeeded',
        stripeEventId: `evt_swagger_test_${Date.now()}`,
        kind: 'template_purchase',
        userId: String(userId),
        productId: String(dto.productId),
        priceListCents: String(listCents),
        priceChargedCents: String(chargedCents),
        discountApplied: discountApplied ? 'true' : 'false',
        discountId,
        amountReceived: chargedCents,
        amount: chargedCents,
        currency,
        paymentIntentId: billingId,
        purchaseSheet,
        simulated: true,
      };

      await this.forwardPurchaseLog(payload);

      // Also populate Feuille 1 so the Flutter "Recent Transactions" table updates immediately.
      // Feuille 1 expects: userId, date, score, txHash, statut, erreur.
      await this.feuille1Model.findOneAndUpdate(
        { userId: String(userId), txHash: String(billingId) },
        {
          $set: {
            userId: String(userId),
            txHash: String(billingId),
            date: new Date(),
            score: Number.isFinite(chargedCents) ? chargedCents : 0,
            statut: 'succes',
            erreur: '',
          },
        },
        { upsert: true, new: true },
      );
      return {
        success: true,
        simulated: true,
        purchaseType: 'template' as const,
        effectiveDiscountPercent: discountPct,
        purchaseSheet,
        sheetFeuille3: this.sheetFeuille3FromPurchaseSheet(
          purchaseSheet as unknown as Record<string, unknown>,
        ),
        webhookUrlConfigured: true,
      };
    }

    let stripePriceId = dto.productId.trim();
    if (!stripePriceId.startsWith('price_')) {
      const plan = await this.planModel.findById(dto.productId).lean();
      if (!plan) throw new NotFoundException('Plan not found');
      stripePriceId = (plan.stripePriceId || '').trim();
      if (!stripePriceId) {
        throw new BadRequestException('Plan has no Stripe price id (stripePriceId)');
      }
    }

    let listCents: number;
    try {
      const priceObj = await this.stripe.prices.retrieve(stripePriceId);
      listCents = priceObj.unit_amount ?? 0;
    } catch {
      throw new BadRequestException('Could not load Stripe price (check STRIPE_SECRET_KEY and price id)');
    }

    const chargedCents = this.applyDiscountCents(listCents, discountPct);
    const discountApplied = discountPct > 0 && chargedCents !== listCents;
    const billingId = `cs_swagger_test_${Date.now()}`;
    const discountId = discountApplied ? `score-${userId}` : null;

    const purchaseSheet = {
      userId: String(userId),
      productId: stripePriceId,
      oldPriceCents: listCents,
      newPriceCents: chargedCents,
      billingId,
    };

    const payload: Record<string, unknown> = {
      eventType: 'checkout.session.completed',
      stripeEventId: `evt_swagger_test_${Date.now()}`,
      mode: 'subscription',
      userId: String(userId),
      priceId: stripePriceId,
      discountId,
      productType: 'subscription',
      amountTotal: chargedCents,
      amountSubtotal: listCents,
      totalDetails: {
        amountDiscount: discountApplied ? listCents - chargedCents : 0,
        amountTax: 0,
      },
      currency,
      customerId: null,
      checkoutSessionId: billingId,
      subscriptionId: null,
      paymentStatus: 'paid',
      purchaseSheet,
      simulated: true,
    };

    await this.forwardPurchaseLog(payload);

    // Keep Feuille 1 in sync for admin dashboard transactions table.
    await this.feuille1Model.findOneAndUpdate(
      { userId: String(userId), txHash: String(billingId) },
      {
        $set: {
          userId: String(userId),
          txHash: String(billingId),
          date: new Date(),
          score: Number.isFinite(chargedCents) ? chargedCents : 0,
          statut: 'succes',
          erreur: '',
        },
      },
      { upsert: true, new: true },
    );
    return {
      success: true,
      simulated: true,
      purchaseType: 'subscription' as const,
      effectiveDiscountPercent: discountPct,
      purchaseSheet,
      sheetFeuille3: this.sheetFeuille3FromPurchaseSheet(
        purchaseSheet as unknown as Record<string, unknown>,
      ),
      webhookUrlConfigured: true,
    };
  }

  /** Persists every purchase log (same as n8n/Sheets payload) for admin dashboard stats. */
  private async persistPurchaseLogEntry(payload: Record<string, unknown>) {
    try {
      const ps = payload.purchaseSheet as
        | { oldPriceCents?: number; newPriceCents?: number; productId?: string; billingId?: string }
        | undefined;
      const oldC = typeof ps?.oldPriceCents === 'number' ? ps.oldPriceCents : 0;
      const newC = typeof ps?.newPriceCents === 'number' ? ps.newPriceCents : 0;
      const saved = Math.max(0, oldC - newC);
      await this.purchaseLogEntryModel.create({
        userId: payload.userId != null ? String(payload.userId) : undefined,
        eventType: payload.eventType != null ? String(payload.eventType) : undefined,
        stripeEventId: payload.stripeEventId != null ? String(payload.stripeEventId) : undefined,
        kind: payload.kind != null ? String(payload.kind) : undefined,
        discountId: payload.discountId != null ? String(payload.discountId) : undefined,
        oldPriceCents: oldC,
        newPriceCents: newC,
        discountSavedCents: saved,
        productId: ps?.productId != null ? String(ps.productId) : undefined,
        billingId: ps?.billingId != null ? String(ps.billingId) : undefined,
        currency: payload.currency != null ? String(payload.currency) : 'usd',
        simulated: payload.simulated === true,
        rawPayload: payload,
      });
    } catch (e) {
      this.logger.warn(`persistPurchaseLogEntry: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /**
   * Admin / Flutter: aggregates persisted purchase logs (aligned with n8n → Sheets data).
   * @param userId omit for global dashboard
   */
  async getAdminPurchaseAnalytics(userId?: string) {
    const match = userId ? { userId } : {};
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const startOfYesterday = new Date(startOfToday);
    startOfYesterday.setUTCDate(startOfYesterday.getUTCDate() - 1);

    const [totalEntries, transactionsToday, transactionsYesterday, agg] = await Promise.all([
      this.purchaseLogEntryModel.countDocuments(match),
      this.purchaseLogEntryModel.countDocuments({
        ...match,
        createdAt: { $gte: startOfToday },
      }),
      this.purchaseLogEntryModel.countDocuments({
        ...match,
        createdAt: { $gte: startOfYesterday, $lt: startOfToday },
      }),
      this.purchaseLogEntryModel.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            sumCharged: { $sum: { $ifNull: ['$newPriceCents', 0] } },
            sumList: { $sum: { $ifNull: ['$oldPriceCents', 0] } },
            sumSaved: { $sum: { $ifNull: ['$discountSavedCents', 0] } },
            discountedCount: {
              $sum: {
                $cond: [{ $gt: ['$discountSavedCents', 0] }, 1, 0],
              },
            },
          },
        },
      ]),
    ]);

    const g = agg[0] || {
      sumCharged: 0,
      sumList: 0,
      sumSaved: 0,
      discountedCount: 0,
    };

    const labels: string[] = [];
    const volumeChargedUsd: number[] = [];
    const volumeDiscountUsd: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date();
      dayStart.setUTCHours(0, 0, 0, 0);
      dayStart.setUTCDate(dayStart.getUTCDate() - i);
      const dayEnd = new Date(dayStart);
      dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
      labels.push(dayStart.toLocaleDateString('en-US', { weekday: 'short' }));
      const dayAgg = await this.purchaseLogEntryModel.aggregate([
        { $match: { ...match, createdAt: { $gte: dayStart, $lt: dayEnd } } },
        {
          $group: {
            _id: null,
            charged: { $sum: { $ifNull: ['$newPriceCents', 0] } },
            saved: { $sum: { $ifNull: ['$discountSavedCents', 0] } },
          },
        },
      ]);
      const row = dayAgg[0];
      volumeChargedUsd.push(Number(((row?.charged ?? 0) / 100).toFixed(2)));
      volumeDiscountUsd.push(Number(((row?.saved ?? 0) / 100).toFixed(2)));
    }
    const volumeCharged7dUsd = Number(volumeChargedUsd.reduce((a, b) => a + b, 0).toFixed(2));
    const volumeDiscount7dUsd = Number(volumeDiscountUsd.reduce((a, b) => a + b, 0).toFixed(2));

    const recent = await this.purchaseLogEntryModel
      .find(match)
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const recentPurchases = recent.map((e) => ({
      billingId: e.billingId,
      productId: e.productId,
      userId: e.userId,
      eventType: e.eventType,
      kind: e.kind,
      discountId: e.discountId,
      oldPriceCents: e.oldPriceCents,
      newPriceCents: e.newPriceCents,
      discountSavedCents: e.discountSavedCents,
      amountChargedUsd: (e.newPriceCents ?? 0) / 100,
      discountSavedUsd: (e.discountSavedCents ?? 0) / 100,
      hasDiscount: (e.discountSavedCents ?? 0) > 0,
      createdAt: (e as any).createdAt,
    }));

    return {
      success: true,
      data: {
        scope: userId ? 'user' : 'global',
        userId: userId ?? null,
        source: 'purchase_log_entries',
        totalEntries,
        transactionsToday,
        transactionsYesterday,
        transactionsDeltaPct:
          transactionsYesterday > 0
            ? Number((((transactionsToday - transactionsYesterday) / transactionsYesterday) * 100).toFixed(1))
            : (transactionsToday > 0 ? 100 : 0),
        volumeChargedUsd: (g.sumCharged ?? 0) / 100,
        volumeListUsd: (g.sumList ?? 0) / 100,
        totalDiscountSavedUsd: (g.sumSaved ?? 0) / 100,
        discountedTransactionsCount: g.discountedCount ?? 0,
        volumeCharged7dUsd,
        volumeDiscount7dUsd,
        chart7d: {
          labels,
          volumeChargedUsd,
          volumeDiscountUsd,
          note: 'Last 7 days UTC — charged = amount paid; discount = savings vs list price',
        },
        recentPurchases,
      },
    };
  }

  /** Daily purchase series for charts (discount count + old/new USD). */
  async getAdminPurchaseSeries(userId: string | undefined, days = 7) {
    const d = Math.min(90, Math.max(1, Math.floor(days)));
    const match = userId ? { userId } : {};

    const now = new Date();
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - (d - 1));

    const items = await this.purchaseLogEntryModel
      .find({ ...match, createdAt: { $gte: start, $lte: now } })
      .select({ createdAt: 1, oldPriceCents: 1, newPriceCents: 1, discountSavedCents: 1 })
      .lean();

    const byDay = new Map<
      string,
      { oldC: number; newC: number; savedC: number; discountedCount: number; totalCount: number }
    >();

    for (const e of items as any[]) {
      const dt = new Date(e.createdAt);
      const key = dt.toISOString().slice(0, 10);
      const row =
        byDay.get(key) || { oldC: 0, newC: 0, savedC: 0, discountedCount: 0, totalCount: 0 };
      const oldC = typeof e.oldPriceCents === 'number' ? e.oldPriceCents : 0;
      const newC = typeof e.newPriceCents === 'number' ? e.newPriceCents : 0;
      const savedC = typeof e.discountSavedCents === 'number' ? e.discountSavedCents : 0;
      row.oldC += oldC;
      row.newC += newC;
      row.savedC += savedC;
      row.totalCount += 1;
      if (savedC > 0) row.discountedCount += 1;
      byDay.set(key, row);
    }

    const labels: string[] = [];
    const discountedCount: number[] = [];
    const oldUsd: number[] = [];
    const newUsd: number[] = [];

    for (let i = 0; i < d; i++) {
      const dayStart = new Date(start);
      dayStart.setUTCDate(dayStart.getUTCDate() + i);
      const key = dayStart.toISOString().slice(0, 10);
      const row = byDay.get(key) || { oldC: 0, newC: 0, savedC: 0, discountedCount: 0, totalCount: 0 };
      labels.push(dayStart.toLocaleDateString('en-US', { weekday: 'short' }));
      discountedCount.push(row.discountedCount);
      oldUsd.push(Number((row.oldC / 100).toFixed(2)));
      newUsd.push(Number((row.newC / 100).toFixed(2)));
    }

    return { labels, discountedCount, oldUsd, newUsd, range: d === 30 ? '30d' : `${d}d` };
  }

  /** Optional POST to STRIPE_PURCHASE_LOG_WEBHOOK_URL (e.g. n8n → Google Sheets). Also persists to DB. */
  private async forwardPurchaseLog(payload: Record<string, unknown>) {
    await this.persistPurchaseLogEntry(payload);
    const sheetRow = this.sheetFeuille3FromPurchaseSheet(
      payload.purchaseSheet as Record<string, unknown> | undefined,
    );
    if (!sheetRow) return;

    const sheet3Url = (this.configService.get<string>('proofOfPlay.sheet3Url') || '').trim();
    if (!sheet3Url) return;
    try {
      await this.sheets.appendByHeader(sheet3Url, 'Feuille 3', sheetRow);
    } catch (e: unknown) {
      this.logger.warn(
        `Purchase log sheet append failed: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  async handleWebhook(rawBody: Buffer, signature: string | string[] | undefined) {
    const webhookSecret = this.configService.get<string>('stripe.webhookSecret');
    if (!webhookSecret) {
      throw new Error('Missing STRIPE_WEBHOOK_SECRET');
    }

    const sig = Array.isArray(signature) ? signature[0] : signature;
    if (!sig) {
      throw new BadRequestException('Missing Stripe-Signature header');
    }

    const event = this.stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = String(session.metadata?.userId || '');
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;

        if (userId && customerId) {
          await this.subscriptionModel.findOneAndUpdate(
            { userId },
            { $set: { userId, stripeCustomerId: customerId } },
            { upsert: true, new: true },
          );
        }

        const subId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id ?? null;
        void this.forwardPurchaseLog({
          eventType: event.type,
          stripeEventId: event.id,
          mode: session.mode,
          userId: session.metadata?.userId ?? null,
          priceId: session.metadata?.priceId ?? null,
          discountId: session.metadata?.discountId ?? null,
          productType: session.metadata?.productType ?? 'subscription',
          amountTotal: session.amount_total,
          amountSubtotal: session.amount_subtotal,
          totalDetails: session.total_details
            ? {
                amountDiscount: session.total_details.amount_discount,
                amountTax: session.total_details.amount_tax,
              }
            : null,
          currency: session.currency,
          customerId: customerId ?? null,
          checkoutSessionId: session.id,
          subscriptionId: subId,
          paymentStatus: session.payment_status,
          purchaseSheet: this.purchaseSheetFromCheckoutSession(session),
        });
        break;
      }

      case 'payment_intent.succeeded': {
        const pi = event.data.object as Stripe.PaymentIntent;
        if (String(pi.metadata?.kind || '') === 'template_purchase') {
          void this.forwardPurchaseLog({
            eventType: event.type,
            stripeEventId: event.id,
            kind: 'template_purchase',
            userId: pi.metadata?.userId ?? null,
            productId: pi.metadata?.templateId ?? null,
            priceListCents: pi.metadata?.priceListCents ?? null,
            priceChargedCents: pi.metadata?.priceChargedCents ?? null,
            discountApplied: pi.metadata?.discountApplied ?? null,
            discountId: pi.metadata?.discountId ?? null,
            amountReceived: pi.amount_received,
            amount: pi.amount,
            currency: pi.currency,
            paymentIntentId: pi.id,
            purchaseSheet: this.purchaseSheetFromTemplatePaymentIntent(pi),
          });
          const uid = String(pi.metadata?.userId || '').trim();
          const tid = String(pi.metadata?.templateId || '').trim();
          if (uid && tid) {
            void this.templatesService.syncTemplatePurchaseOnchainFromStripeIntent({
              userId: uid,
              templateId: tid,
              paymentIntentId: pi.id,
            });
          }
        }
        break;
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
        const subscriptionId = sub.id;
        const status = sub.status;
        const priceId = sub.items.data[0]?.price?.id || null;
        const currentPeriodEndUnix: number | null =
          (sub as any)['current_period_end'] ?? (sub as any)['currentPeriodEnd'] ?? null;
        const currentPeriodEnd = currentPeriodEndUnix
          ? new Date(currentPeriodEndUnix * 1000)
          : null;

        let userId = String(sub.metadata?.userId || '');
        if (!userId) {
          const existing = await this.subscriptionModel.findOne({ stripeCustomerId: customerId }).lean();
          userId = existing?.userId || '';
        }

        if (userId) {
          await this.subscriptionModel.findOneAndUpdate(
            { userId },
            {
              $set: {
                userId,
                stripeCustomerId: customerId,
                stripeSubscriptionId: subscriptionId,
                status,
                priceId,
                currentPeriodEnd,
              },
            },
            { upsert: true, new: true },
          );

          await this.applySubscriptionToUser(userId, priceId, status);
        }
        break;
      }

      default:
        break;
    }

    return { received: true };
  }
}
