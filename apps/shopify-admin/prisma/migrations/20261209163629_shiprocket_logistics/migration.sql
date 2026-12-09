CREATE TABLE "LogisticsShipment" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "shopifyOrderId" TEXT NOT NULL,
    "orderNumber" TEXT,
    "webhookId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "orderSnapshot" JSONB,
    "leaseUntil" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "paymentMethod" TEXT,
    "shiprocketOrderId" TEXT,
    "shiprocketShipmentId" TEXT,
    "selectedCourierId" INTEGER,
    "selectedCourierName" TEXT,
    "selectedCourierRate" DOUBLE PRECISION,
    "selectionReason" TEXT,
    "selectedAt" TIMESTAMP(3),
    "awbNumber" TEXT,
    "trackingUrl" TEXT,
    "labelUrl" TEXT,
    "pickupStatus" TEXT,
    "fulfillmentId" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "missingWeightLineIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "shipmentCreatedAt" TIMESTAMP(3),
    "awbAssignedAt" TIMESTAMP(3),
    "fulfillmentUpdatedAt" TIMESTAMP(3),

    CONSTRAINT "LogisticsShipment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LogisticsShipment_shop_shopifyOrderId_key"
ON "LogisticsShipment"("shop", "shopifyOrderId");
CREATE INDEX "LogisticsShipment_status_leaseUntil_idx"
ON "LogisticsShipment"("status", "leaseUntil");
CREATE INDEX "LogisticsShipment_createdAt_idx"
ON "LogisticsShipment"("createdAt");
