const signatures = [
  { bytes: [0x25, 0x50, 0x44, 0x46, 0x2d], contentType: "application/pdf", extension: "pdf" },
  { bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], contentType: "image/png", extension: "png" },
  { bytes: [0xff, 0xd8, 0xff], contentType: "image/jpeg", extension: "jpg" },
];

/** Identifies a file by its first bytes, so a renamed program cannot pass as a document. */
export function detectFileType(file: Uint8Array) {
  return signatures.find(({ bytes }) => bytes.every((byte, index) => file[index] === byte)) ?? null;
}
