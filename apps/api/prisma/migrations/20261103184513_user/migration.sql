-- CreateTable
CREATE TABLE "User" (
  "id" text NOT NULL,
  "user_name" text,
  "role" text NOT NULL DEFAULT 'OPERATOR',
  "avatar_url" text,
  "email" text NOT NULL,
  "email_confirmed" boolean NOT NULL DEFAULT FALSE,
  "email_confirmed_at" timestamp(3),
  "password" text NOT NULL,
  "provider" text NOT NULL DEFAULT 'local',
  "provider_id" text,
  "provider_email" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User" ("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_provider_email_key" ON "User" ("provider_email");

