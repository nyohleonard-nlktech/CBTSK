export type Photo = { src: `/${string}`; alt: string; caption: string; width: number; height: number };

export const campusPhoto: Photo = {
  src: "/photos/kumba-academic-complex.webp",
  alt: "Two-storey academic complex with long balconies around a green courtyard",
  caption: "The academic complex, Kumba Campus",
  width: 1024, height: 768,
};

export const campusSignPhoto: Photo = {
  src: "/photos/kumba-academic-complex-sign.webp",
  alt: "Academic complex sign on a yellow wall beside a patterned breeze-block screen",
  caption: "The academic complex sign",
  width: 1029, height: 768,
};

export const leaderPhoto: Photo = {
  src: "/photos/dr-chubuin-collins-kabeleh.webp",
  alt: "Dr Chubuin Collins Kabeleh in doctoral robes",
  caption: "Dr Chubuin Collins Kabeleh",
  width: 600, height: 900,
};

/** Chapel during the 2026/2027 orientation. */
export const chapelPhotos: Photo[] = [
  { src: "/photos/chapel-service-message.webp", alt: "A speaker with a microphone at the chapel lectern", caption: "Sharing the message", width: 1020, height: 768 },
  { src: "/photos/chapel-service-worship.webp", alt: "Students standing in rows and singing from their phones", caption: "Singing together", width: 1365, height: 768 },
  { src: "/photos/chapel-service-gathering.webp", alt: "Students seated in chapel, listening", caption: "Listening in chapel", width: 1020, height: 768 },
  { src: "/photos/chapel-service-prayer.webp", alt: "Students standing for prayer", caption: "Standing for prayer", width: 1365, height: 768 },
  { src: "/photos/chapel-service-worship-team.webp", alt: "Musicians with drums leading the chapel in worship", caption: "Leading worship", width: 1365, height: 768 },
  { src: "/photos/chapel-service-congregation.webp", alt: "The full chapel standing during the service", caption: "The whole chapel", width: 1365, height: 768 },
  { src: "/photos/chapel-service-community.webp", alt: "Members of the seminary community seated in chapel", caption: "The seminary community", width: 1020, height: 768 },
];
