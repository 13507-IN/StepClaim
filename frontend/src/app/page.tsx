import type { Metadata } from 'next';
import { HomeLandingClient } from '@/components/landing/home-landing-client';
import { JsonLd } from '@/components/seo/json-ld';
import {
  createPageMetadata,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  path: '/',
  description: SITE_DESCRIPTION,
  includeDefaultOgImage: false,
});

const homeStructuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icon-512x512.png`,
      email: 'rishirajnatj@gmail.com',
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: 'rishirajnatj@gmail.com',
      },
      sameAs: ['https://github.com/13507-IN/StepClaim'],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: SITE_URL,
      applicationCategory: 'HealthApplication',
      applicationSubCategory: 'Fitness & Location Game',
      operatingSystem: 'Web, iOS, Android (PWA)',
      description: SITE_DESCRIPTION,
      featureList: [
        'Uber H3 Resolution-10 hexagonal territory grid',
        'Enclosed loop flood-fill capture',
        '2D Kalman GPS smoothing and anti-spoof speed verification',
        'Real-time Web Push rival alerts with 2x XP reclaim bounties',
        'Animated 4:5 and 9:16 Capture Replay video export',
      ],
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      author: {
        '@type': 'Person',
        name: 'Rishiraj',
        url: `${SITE_URL}/developer`,
      },
    },
  ],
};

export default function LandingPage() {
  return (
    <>
      <JsonLd data={homeStructuredData} />
      <HomeLandingClient />
    </>
  );
}
