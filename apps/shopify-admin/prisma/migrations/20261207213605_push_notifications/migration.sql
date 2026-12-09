CREATE TABLE "PushSubscription" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'web',
    "anonymousId" TEXT,
    "customerId" TEXT,
    "transactional" BOOLEAN NOT NULL DEFAULT true,
    "marketing" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PushSubscription_token_key" ON "PushSubscription"("token");
CREATE INDEX "PushSubscription_anonymousId_idx" ON "PushSubscription"("anonymousId");
CREATE INDEX "PushSubscription_customerId_idx" ON "PushSubscription"("customerId");
CREATE INDEX "PushSubscription_active_idx" ON "PushSubscription"("active");

CREATE TABLE "PushDeliveryLog" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "topic" TEXT,
    "subscriptionId" TEXT,
    "token" TEXT,
    "status" TEXT NOT NULL,
    "errorCode" TEXT,
    "webhookId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushDeliveryLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PushDeliveryLog_topic_webhookId_key"
ON "PushDeliveryLog"("topic", "webhookId");
CREATE INDEX "PushDeliveryLog_subscriptionId_idx" ON "PushDeliveryLog"("subscriptionId");
CREATE INDEX "PushDeliveryLog_createdAt_idx" ON "PushDeliveryLog"("createdAt");
