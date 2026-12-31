import type { Metadata } from 'next';
import { DemoClient } from '@/app/demo/demo-client';
import { JsonLd } from '@/components/seo/json-ld';
import { createPageMetadata, SITE_URL } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Interactive Territory Map Demo',
  description:
    'Play through an interactive StepClaim territory board. Watch runners capture hexagonal tiles, trigger overlap battles, and climb the live leaderboard.',
  path: '/demo',
  keywords: [
    'StepClaim demo',
    'interactive territory map',
    'hex territory game demo',
    'GPS battle simulation',
  ],
});

const demoStructuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/demo#webpage`,
      url: `${SITE_URL}/demo`,
      name: 'Interactive Territory Map Demo | StepClaim',
      description:
        'Explore how StepClaim hexagonal territory captures and rival battles unfold across a shared neighborhood map.',
      isPartOf: { '@id': `${SITE_URL}/#website` },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Interactive Demo', item: `${SITE_URL}/demo` },
      ],
    },
  ],
};

export default function DemoPage() {
  return (
    <>
      <JsonLd data={demoStructuredData} />
      <DemoClient />
    </>
  );
}
