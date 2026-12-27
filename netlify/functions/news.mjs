import { getStore } from "@netlify/blobs";

const STORE_NAME = "rail-watch-news";
const ARTICLES_KEY = "articles";
const SETTINGS_KEY = "settings";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function isAuthorized(req) {
  const configuredPin = Netlify.env.get("ADMIN_PIN");
  if (!configuredPin) {
    return { ok: false, status: 503, error: "ADMIN_PIN environment variable is not set on Netlify. Please set ADMIN_PIN in Site configuration > Environment variables." };
  }
  const provided = req.headers.get("x-admin-pin") || "";
  if (provided !== configuredPin) {
    return { ok: false, status: 401, error: "गलत पिन! कृपया सही रिपोर्टर पिन डालें (Invalid Reporter PIN)." };
  }
  return { ok: true };
}

export default async (req) => {
  const url = new URL(req.url);
  const store = getStore(STORE_NAME);
  const action = url.searchParams.get("action") || "";

  try {
    // Public GET: fetch all published articles & optional ticker/ad settings
    if (req.method === "GET") {
      if (action === "ping") {
        const hasPin = Boolean(Netlify.env.get("ADMIN_PIN"));
        return json({ ok: true, mode: "netlify-blobs", pinConfigured: hasPin });
      }
      const articles = (await store.get(ARTICLES_KEY, { type: "json" })) || [];
      const settings = (await store.get(SETTINGS_KEY, { type: "json" })) || null;
      return json({ ok: true, articles, settings });
    }

    // Verify PIN for all write actions
    const auth = isAuthorized(req);
    if (!auth.ok) {
      return json({ ok: false, error: auth.error }, auth.status);
    }

    if (action === "verify") {
      return json({ ok: true, message: "PIN verified" });
    }

    // Save settings (advertisement banner text/link, desk phone, etc.)
    if (req.method === "PUT" && action === "settings") {
      const body = await req.json();
      await store.setJSON(SETTINGS_KEY, body);
      return json({ ok: true, settings: body });
    }

    // Create a new article
    if (req.method === "POST") {
      const article = await req.json();
      if (!article || !article.title || !article.content) {
        return json({ ok: false, error: "शीर्षक और पूरी ख़बर आवश्यक हैं।" }, 400);
      }
      const articles = (await store.get(ARTICLES_KEY, { type: "json" })) || [];
      const normalizedImages = Array.isArray(article.images)
        ? article.images
          .filter((img) => img && img.url)
          .slice(0, 3)
          .map((img) => ({
            url: String(img.url).trim(),
            caption: String(img.caption || "").trim(),
          }))
        : [];
      const firstImage = String(article.image || (normalizedImages[0]?.url || "")).trim();
      const newArticle = {
        id: article.id || `rw-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: String(article.title).trim(),
        category: String(article.category || "ताज़ा ख़बर").trim(),
        author: String(article.author || "बृज मोहन निरंजन").trim(),
        summary: String(article.summary || "").trim(),
        content: String(article.content).trim(),
        image: firstImage,
        images: normalizedImages,
        date: article.date || new Date().toISOString().slice(0, 10),
        breaking: Boolean(article.breaking),
        featured: Boolean(article.featured),
        views: Number(article.views || 0),
        createdAt: new Date().toISOString(),
      };
      // If marked featured, unfeature others so top story stays clear
      if (newArticle.featured) {
        articles.forEach((a) => {
          a.featured = false;
        });
      }
      articles.unshift(newArticle);
      await store.setJSON(ARTICLES_KEY, articles);
      return json({ ok: true, article: newArticle }, 201);
    }

    // Update an existing article
    if (req.method === "PUT") {
      const updated = await req.json();
      if (!updated || !updated.id) {
        return json({ ok: false, error: "Article ID is required." }, 400);
      }
      const articles = (await store.get(ARTICLES_KEY, { type: "json" })) || [];
      const idx = articles.findIndex((a) => a.id === updated.id);
      if (idx === -1) {
        return json({ ok: false, error: "Article not found." }, 404);
      }
      if (updated.featured) {
        articles.forEach((a) => {
          a.featured = false;
        });
      }
      articles[idx] = {
        ...articles[idx],
        ...updated,
        updatedAt: new Date().toISOString(),
      };
      await store.setJSON(ARTICLES_KEY, articles);
      return json({ ok: true, article: articles[idx] });
    }

    // Delete an article
    if (req.method === "DELETE") {
      const id = url.searchParams.get("id");
      if (!id) {
        return json({ ok: false, error: "Article ID is required." }, 400);
      }
      const articles = (await store.get(ARTICLES_KEY, { type: "json" })) || [];
      const filtered = articles.filter((a) => a.id !== id);
      await store.setJSON(ARTICLES_KEY, filtered);
      return json({ ok: true, deletedId: id });
    }

    return json({ ok: false, error: "Method not allowed" }, 405);
  } catch (err) {
    return json({ ok: false, error: err?.message || "Server error" }, 500);
  }
};

export const config = {
  path: "/api/news",
};
