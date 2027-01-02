import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/site/page-header";
import { NothingYet } from "@/features/site/empty-page";
import { formatDate } from "@/lib/format";
import { publicNewsPost } from "@/lib/server/website";

export const revalidate = 60;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = (await publicNewsPost((await params).slug))?.[0];
  return post ? { title: post.title, description: post.summary ?? undefined } : { title: "News" };
}

export default async function NewsPostPage({ params }: Props) {
  const posts = await publicNewsPost((await params).slug);
  if (posts?.length === 0) notFound();
  if (!posts) return <div className="page-width py-16"><NothingYet failed text="" /></div>;
  const [post] = posts;
  return (
    <>
      <PageHeader title={post.title} intro={formatDate(post.published_on)} />
      <article className="page-width py-12 lg:py-16">
        <div className="max-w-[70ch] space-y-6">
          {/* eslint-disable-next-line @next/next/no-img-element -- the photo is already made small when staff upload it */}
          {post.photo_id && <img src={`/api/site/photos/${post.photo_id}`} alt="" className="w-full rounded-card" />}
          {post.summary && <p className="text-xl">{post.summary}</p>}
          <p className="whitespace-pre-wrap text-lg leading-relaxed">{post.body}</p>
          <p className="border-t border-line pt-4"><Link href="/news" className="text-link inline-flex min-h-11 items-center">All news</Link></p>
        </div>
      </article>
    </>
  );
}
