import type { AboutValueCard } from "@/lib/about-values";
import type { FaqItem } from "@/lib/faqs";

export type PropertySettings = {
  hotelName: string;
  tagline: string;
  description: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  mapUrl: string;
  /** Front desk hours shown on the website footer / contact page. */
  officeHours?: string;
  /** About page "Prime location" list on the website. */
  aboutNearby?: { place: string; distance: string }[];
  whatsapp: string | null;
  whatsapp_url: string | null;
  emergencyPhone: string;
  emergencyLabel: string;
  fullAddress: string;
  logoUrl: string;
  coverImageUrl: string;
  /** Public https URL used in guest email headers (optional override). */
  emailLogoUrl: string;
  /** Email header logo height in px. */
  emailLogoMaxHeight: number;
  /** Email header logo max width in px. */
  emailLogoMaxWidth: number;
  primaryColor: string;
  accentColor: string;
  dashboardPrimaryColor: string;
  dashboardAccentColor: string;
  website: string;
  instagram: string;
  facebook: string;
  twitter: string;
  youtube: string;
  linkedin: string;
  threads: string;
  checkInTime: string;
  checkOutTime: string;
  minStay: number;
  maxStay: number;
  advanceBookingDays: number;
  cancellationWindowHours: number;
  cancellationPolicy: "flexible" | "moderate" | "strict";
  depositPercent: number;
  allowChildren: boolean;
  allowPets: boolean;
  smokingAllowed: boolean;
  houseRules: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  roomsFilterMinPrice: number;
  roomsFilterMaxPrice: number;
  heroShowBadge: boolean;
  heroBadgeText: string;
  heroPrimaryCtaLabel: string;
  heroPrimaryCtaHref: string;
  heroSecondaryCtaLabel: string;
  heroSecondaryCtaHref: string;
  heroImageUrl: string;
  heroImageAlt: string;
  heroShowStats: boolean;
  heroStat1Value: string;
  heroStat1Label: string;
  heroStat2Value: string;
  heroStat2Label: string;
  heroStat3Value: string;
  heroStat3Label: string;
  heroShowTrustBadge: boolean;
  heroTrustTitle: string;
  heroTrustSubtitle: string;
  homeCtaShow: boolean;
  homeCtaTitleLine1: string;
  homeCtaTitleLine2: string;
  homeCtaDescription: string;
  homeCtaPrimaryLabel: string;
  homeCtaPrimaryHref: string;
  homeCtaSecondaryLabel: string;
  homeCtaSecondaryHref: string;
  homeCtaShowSecondary: boolean;
  aboutBadgeText: string;
  aboutTitleLine1: string;
  aboutTitleAccent: string;
  aboutIntro: string;
  aboutMissionHeading: string;
  aboutMissionParagraph1: string;
  aboutMissionParagraph2: string;
  aboutShowMissionStats: boolean;
  aboutStat1Value: string;
  aboutStat1Label: string;
  aboutStat2Value: string;
  aboutStat2Label: string;
  aboutStat3Value: string;
  aboutStat3Label: string;
  aboutShowBrokerage: boolean;
  aboutBrokerageValue: string;
  aboutBrokerageLabel: string;
  aboutValuesBadge: string;
  aboutValuesHeading: string;
  aboutValues: AboutValueCard[];
  aboutCtaHeading: string;
  aboutCtaDescription: string;
  aboutCtaPrimaryLabel: string;
  aboutCtaPrimaryHref: string;
  aboutCtaSecondaryLabel: string;
  aboutCtaSecondaryHref: string;
  aboutCtaShowSecondary: boolean;
  faqBadgeText: string;
  faqTitleLine1: string;
  faqTitleAccent: string;
  faqIntro: string;
  faqs: FaqItem[];
  faqCtaLabel: string;
  faqCtaHref: string;
  /** Email unpaid guests for the current calendar month on configured days. */
  rentRemindersEnabled: boolean;
  /** Calendar days of the month to send reminders (1–28). */
  rentReminderDays: number[];
  /** Names shown when adding extra charges on a resident. */
  extraFacilityPresets: string[];
};

export type PublicPropertySettings = Pick<
  PropertySettings,
  | "hotelName"
  | "tagline"
  | "description"
  | "email"
  | "phone"
  | "address"
  | "city"
  | "country"
  | "mapUrl"
  | "whatsapp"
  | "whatsapp_url"
  | "emergencyPhone"
  | "emergencyLabel"
  | "fullAddress"
  | "logoUrl"
  | "primaryColor"
  | "accentColor"
  | "website"
  | "instagram"
  | "facebook"
  | "twitter"
  | "youtube"
  | "linkedin"
  | "threads"
  | "roomsFilterMinPrice"
  | "roomsFilterMaxPrice"
  | "heroShowBadge"
  | "heroBadgeText"
  | "heroPrimaryCtaLabel"
  | "heroPrimaryCtaHref"
  | "heroSecondaryCtaLabel"
  | "heroSecondaryCtaHref"
  | "heroImageUrl"
  | "heroImageAlt"
  | "heroShowStats"
  | "heroStat1Value"
  | "heroStat1Label"
  | "heroStat2Value"
  | "heroStat2Label"
  | "heroStat3Value"
  | "heroStat3Label"
  | "heroShowTrustBadge"
  | "heroTrustTitle"
  | "heroTrustSubtitle"
  | "homeCtaShow"
  | "homeCtaTitleLine1"
  | "homeCtaTitleLine2"
  | "homeCtaDescription"
  | "homeCtaPrimaryLabel"
  | "homeCtaPrimaryHref"
  | "homeCtaSecondaryLabel"
  | "homeCtaSecondaryHref"
  | "homeCtaShowSecondary"
  | "aboutBadgeText"
  | "aboutTitleLine1"
  | "aboutTitleAccent"
  | "aboutIntro"
  | "aboutMissionHeading"
  | "aboutMissionParagraph1"
  | "aboutMissionParagraph2"
  | "aboutShowMissionStats"
  | "aboutStat1Value"
  | "aboutStat1Label"
  | "aboutStat2Value"
  | "aboutStat2Label"
  | "aboutStat3Value"
  | "aboutStat3Label"
  | "aboutShowBrokerage"
  | "aboutBrokerageValue"
  | "aboutBrokerageLabel"
  | "aboutValuesBadge"
  | "aboutValuesHeading"
  | "aboutValues"
  | "aboutCtaHeading"
  | "aboutCtaDescription"
  | "aboutCtaPrimaryLabel"
  | "aboutCtaPrimaryHref"
  | "aboutCtaSecondaryLabel"
  | "aboutCtaSecondaryHref"
  | "aboutCtaShowSecondary"
  | "faqBadgeText"
  | "faqTitleLine1"
  | "faqTitleAccent"
  | "faqIntro"
  | "faqs"
  | "faqCtaLabel"
  | "faqCtaHref"
>;
