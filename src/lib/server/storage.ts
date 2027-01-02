import "server-only";
import { AwsClient } from "aws4fetch";
import { env } from "./env";
import { ApiError } from "./http";

const linkLifetimeSeconds = 300;

function storage() {
  const settings = env.storage();
  if (!settings) throw new ApiError(503, "Document uploads are not set up yet.");
  const { endpoint, bucket, region, accessKeyId, secretAccessKey } = settings;
  return {
    client: new AwsClient({ accessKeyId, secretAccessKey, region, service: "s3" }),
    address: (key: string) => `${endpoint}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`,
  };
}

export async function storeFile(key: string, bytes: Uint8Array<ArrayBuffer>, contentType: string): Promise<void> {
  const { client, address } = storage();
  const response = await client.fetch(address(key), { method: "PUT", body: bytes, headers: { "Content-Type": contentType } });
  if (!response.ok) throw new Error(`Storage refused an upload with status ${response.status}`);
}

export async function readFile(key: string): Promise<Response> {
  const { client, address } = storage();
  const response = await client.fetch(address(key));
  if (!response.ok) throw new Error(`Storage refused a download with status ${response.status}`);
  return response;
}

export async function deleteFile(key: string): Promise<void> {
  const { client, address } = storage();
  const response = await client.fetch(address(key), { method: "DELETE" });
  if (!response.ok && response.status !== 404) throw new Error(`Storage refused a deletion with status ${response.status}`);
}

/** A private link to one file that stops working after five minutes. */
export async function temporaryLink(key: string, contentType: string): Promise<string> {
  const { client, address } = storage();
  const url = new URL(address(key));
  url.searchParams.set("X-Amz-Expires", String(linkLifetimeSeconds));
  url.searchParams.set("response-content-type", contentType);
  return (await client.sign(url, { method: "GET", aws: { signQuery: true } })).url;
}
