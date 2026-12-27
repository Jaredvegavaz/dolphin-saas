-- Parts of Dolphin a restaurant does not use. Empty for everyone who already has an account:
-- nothing disappears from their screens.
ALTER TABLE "Organization" ADD COLUMN "hiddenFeatures" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
