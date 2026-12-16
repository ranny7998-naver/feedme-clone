import type { SupabaseClient } from "@supabase/supabase-js";

import type { ConvertSuccess } from "@/lib/convert";

export type SavedArticlesClient = SupabaseClient;

export const SAVED_ARTICLE_LIMIT = 200;

export type SavedArticleInput = ConvertSuccess & { sourceUrl: string };

export type SaveOutcome = { status: "created" | "updated" | "limit" | "unauthenticated" | "failed" };

export type SavedArticleSummary = {
  id: string;
  sourceUrl: string;
  title: string;
  site: string;
  domain: string;
  wordCount: number;
  savedAt: string;
};

export type SavedArticle = SavedArticleSummary & { author: string; markdown: string };

type SummaryRow = {
  id: string;
  source_url: string;
  title: string;
  site: string;
  domain: string;
  word_count: number;
  updated_at: string;
};

type ArticleRow = SummaryRow & { author: string; markdown: string };

const SUMMARY_COLUMNS = "id, source_url, title, site, domain, word_count, updated_at";
const ARTICLE_COLUMNS = `${SUMMARY_COLUMNS}, author, markdown`;

function toSummary(row: SummaryRow): SavedArticleSummary {
  return {
    id: row.id,
    sourceUrl: row.source_url,
    title: row.title,
    site: row.site,
    domain: row.domain,
    wordCount: row.word_count,
    savedAt: row.updated_at,
  };
}

/** 같은 글인지 판단하는 키. 사용자가 입력한 주소에서 `#` 이후만 뗀다. */
export function sourceKey(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? url : url.slice(0, hash);
}

export async function saveArticle(client: SavedArticlesClient, input: SavedArticleInput): Promise<SaveOutcome> {
  try {
    const { data, error } = await client.rpc("save_article", {
      p_source_url: sourceKey(input.sourceUrl),
      p_title: input.title,
      p_author: input.author,
      p_site: input.site,
      p_domain: input.domain,
      p_word_count: input.wordCount,
      p_markdown: input.markdown,
    });
    if (error) {
      if (error.message.includes("saved_articles_limit")) return { status: "limit" };
      if (error.message.includes("not_authenticated")) return { status: "unauthenticated" };
      return { status: "failed" };
    }
    return { status: data === "updated" ? "updated" : "created" };
  } catch {
    return { status: "failed" };
  }
}

export async function listSavedArticles(client: SavedArticlesClient): Promise<SavedArticleSummary[]> {
  const { data, error } = await client
    .from("saved_articles")
    .select(SUMMARY_COLUMNS)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as SummaryRow[]).map(toSummary);
}

export async function getSavedArticle(client: SavedArticlesClient, id: string): Promise<SavedArticle | null> {
  const { data, error } = await client.from("saved_articles").select(ARTICLE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as unknown as ArticleRow;
  return { ...toSummary(row), author: row.author, markdown: row.markdown };
}

export async function deleteSavedArticle(client: SavedArticlesClient, id: string): Promise<boolean> {
  const { data, error } = await client.from("saved_articles").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}
