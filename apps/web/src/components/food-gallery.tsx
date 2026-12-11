'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { discoverEventsRequest } from '@/lib/events-client';

const inspiration = [
  {
    id: 'thali',
    src: 'https://images.unsplash.com/photo-1680993032090-1ef7ea9b51e5?auto=format&fit=max&w=1400&q=85',
    title: 'A little of everything',
    alt: 'A full thali with puri, rice, dal and sabzi',
    credit: 'Zoshua Colah',
    href: 'https://unsplash.com/photos/a-silver-plate-topped-with-rice-and-different-types-of-food-dncjnYtmWHo',
  },
  {
    id: 'puri',
    src: 'https://images.unsplash.com/photo-1789990642068-0840cf55e1cf?auto=format&fit=crop&w=1000&q=80',
    title: 'Comfort, served warm',
    alt: 'Golden puris served with a bowl of potato curry',
    credit: 'Zoshua Colah',
    href: 'https://unsplash.com/photos/vegetable-curry-with-fried-bread-breakfast-wumiquDTCOs',
  },
  {
    id: 'meal',
    src: 'https://images.unsplash.com/photo-1711153419402-336ee48f2138?auto=format&fit=crop&w=1000&q=80',
    title: 'Made with a little care',
    alt: 'An Indian meal with flatbread, vegetables and side dishes',
    credit: 'fuseviews',
    href: 'https://unsplash.com/photos/a-metal-tray-topped-with-different-types-of-food-bKmSUcAGrvI',
  },
];

export function FoodGallery() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <GalleryContent />
    </QueryClientProvider>
  );
}

function GalleryContent() {
  const events = useQuery({
    queryKey: ['home-gallery'],
    queryFn: () => discoverEventsRequest({}),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const photos = (events.data ?? [])
    .flatMap((event) =>
      event.images.map((image) => ({
        ...image,
        eventId: event.id,
        title: event.title,
        city: event.city,
      })),
    )
    .slice(0, 6);
  return (
    <section
      className="food-gallery-section"
      id="food-gallery"
      aria-labelledby="gallery-heading"
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">GOOD FOOD. BEAUTIFUL CONNECTIONS.</p>
          <h2 id="gallery-heading">A glimpse of goodness.</h2>
        </div>
        <Link href="/events/manage" className="text-link">
          Share your meal photos <span aria-hidden="true">↗</span>
        </Link>
      </div>
      <p className="section-intro">
        Every plate has a story. Here&apos;s a little inspiration from the meals
        that bring us together.
      </p>
      {photos.length > 0 && (
        <div className="food-gallery-grid community-photo-grid">
          {photos.map((photo) => (
            <Link
              key={photo.id}
              href={`/events/${photo.eventId}`}
              className="food-gallery-card"
            >
              <div className="gallery-image-wrap">
                <Image
                  src={photo.url}
                  alt={photo.altText}
                  fill
                  sizes="(max-width: 600px) 90vw, 33vw"
                  unoptimized
                />
              </div>
              <div className="gallery-caption">
                <h3>{photo.title}</h3>
                <span>{photo.city} · Community meal</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      <div className="food-gallery-grid">
        {inspiration.map((photo) => (
          <figure className="food-gallery-card" key={photo.id}>
            <div className="gallery-image-wrap">
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                sizes="(max-width: 600px) 90vw, 33vw"
              />
              <span className="gallery-label">Food inspiration</span>
            </div>
            <figcaption className="gallery-caption">
              <h3>{photo.title}</h3>
              <a href={photo.href} target="_blank" rel="noopener noreferrer">
                {photo.credit} / Unsplash ↗
              </a>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="gallery-invitation">
        <span aria-hidden="true">♡</span>
        <p>
          Cooking for your community? Add photos to your meal listing, and your
          published meal can appear here.
        </p>
        <Link href="/events/new">Host a meal ↗</Link>
      </div>
    </section>
  );
}
