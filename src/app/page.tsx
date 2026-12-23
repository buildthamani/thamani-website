import { HeroSection } from "@/components/sections/hero-section";
import { ClaritySection } from "@/components/sections/clarity-section";
import { ValueSection } from "@/components/sections/value-section";
import { FreedomSection } from "@/components/sections/freedom-section";
import { PrivacySection } from "@/components/sections/privacy-section";
import { IphoneSection } from "@/components/sections/iphone-section";
import { FreeDaysSection } from "@/components/sections/free-days-section";
import { NewsletterSection } from "@/components/sections/newsletter-section";
import { FooterSection } from "@/components/sections/footer-section";
import { PersistentNav } from "@/components/layout/persistent-nav";
import { CustomCursor } from "@/components/layout/custom-cursor";
import { ScrollIndicator } from "@/components/layout/scroll-indicator";
import { FloatingCTA } from "@/components/ui/floating-cta";
import { StackPinner } from "@/components/layout/stack-pinner";

export default function Home() {
  return (
    <main>
      <PersistentNav />
      <CustomCursor />
      <ScrollIndicator />
      <FloatingCTA />
      <StackPinner />
      <HeroSection />
      <ClaritySection />
      <ValueSection />
      <FreedomSection />
      <PrivacySection />
      <IphoneSection />
      <FreeDaysSection />
      <NewsletterSection />
      <FooterSection />
    </main>
  );
}
