import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/site/page-header";
import { NothingYet } from "@/features/site/empty-page";
import { formatDate } from "@/lib/format";
import { publicNews } from "@/lib/server/website";

export const revalidate = 60;
export const metadata: Metadata = { title: "News", description: "News from Cameroon Baptist Theological Seminary, Kumba Campus." };

export default async function NewsPage() {
  const posts = await publicNews();
  return (
    <>
      <PageHeader title="News" intro="What is happening at the Kumba Campus." />
      <div className="page-width py-12 lg:py-16">
        {!posts?.length ? <NothingYet failed={posts === null} text="There is no news yet." /> : (
          <ul className="max-w-4xl divide-y divide-line border-y border-line">
            {posts.map((post) => (
              <li key={post.slug} className="grid gap-5 py-8 sm:grid-cols-[14rem_1fr] sm:gap-8">
                {post.photo_id && (
                  // eslint-disable-next-line @next/next/no-img-element -- the photo is already made small when staff upload it
                  <img src={`/api/site/photos/${post.photo_id}`} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-card object-cover" />
                )}
                <div className={post.photo_id ? "" : "sm:col-span-2"}>
                  <p className="text-muted">{formatDate(post.published_on)}</p>
                  <h2 className="mt-1 text-2xl"><Link href={`/news/${post.slug}`} className="hover:text-crest hover:underline">{post.title}</Link></h2>
                  {post.summary && <p className="mt-2 text-lg">{post.summary}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
