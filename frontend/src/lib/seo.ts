import type { Metadata } from 'next';

const RAW_SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://stepclaim.cv';

export const SITE_URL = RAW_SITE_URL.replace(/\/+$/, '');
export const BACKEND_URL = (
  process.env.NEXT_PUBLIC_BACKEND_URL?.trim() || 'http://localhost:5000'
).replace(/\/+$/, '');

export const SITE_NAME = 'StepClaim';
export const SITE_DEFAULT_TITLE =
  'StepClaim — GPS Territory Capture Game for Running, Walking & Cycling';
export const SITE_DESCRIPTION =
  'Claim real-world Uber H3 resolution-10 hex territories as you run, walk, or cycle. Track routes with strict GPS, close loops to sweep tiles, defend turf with 2x XP bounties, and share animated Capture Replays.';

export const SITE_KEYWORDS = [
  'StepClaim',
  'GPS territory game',
  'running territory capture',
  'Uber H3 game',
  'fitness territory map',
  'walking territory app',
  'cycling route game',
  'real world conquest game',
  'GPS running tracker game',
  'capture replay',
];

export function getMetadataBase(): URL {
  try {
    return new URL(SITE_URL);
  } catch {
    return new URL('https://stepclaim.cv');
  }
}

interface PageMetadataOptions {
  title?: Metadata['title'];
  description?: string;
  path?: string;
  noIndex?: boolean;
  noFollow?: boolean;
  keywords?: string[];
  type?: 'website' | 'article' | 'profile';
  includeDefaultOgImage?: boolean;
}

export function createPageMetadata({
  title,
  description = SITE_DESCRIPTION,
  path = '/',
  noIndex = false,
  noFollow = false,
  keywords,
  type = 'website',
  includeDefaultOgImage = true,
}: PageMetadataOptions = {}): Metadata {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const titleText =
    typeof title === 'string'
      ? `${title} | ${SITE_NAME}`
      : SITE_DEFAULT_TITLE;
  const defaultImages = includeDefaultOgImage
    ? [
        {
          url: '/opengraph-image',
          width: 1200,
          height: 630,
          alt: `${SITE_NAME} — Claim real-world Uber H3 hex territory as you walk, run, or cycle`,
        },
      ]
    : undefined;

  return {
    ...(title ? { title } : {}),
    description,
    ...(keywords ? { keywords } : {}),
    alternates: {
      canonical: normalizedPath,
    },
    openGraph: {
      type,
      locale: 'en_US',
      url: normalizedPath,
      siteName: SITE_NAME,
      title: titleText,
      description,
      ...(defaultImages ? { images: defaultImages } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: titleText,
      description,
      ...(defaultImages ? { images: ['/opengraph-image'] } : {}),
    },
    robots: noIndex
      ? {
          index: false,
          follow: !noFollow,
          googleBot: {
            index: false,
            follow: !noFollow,
          },
        }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
  };
}
