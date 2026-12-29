import { getStore } from "@netlify/blobs";

const STORE_NAME = "rail-watch-news";
const ARTICLES_KEY = "articles";
const SETTINGS_KEY = "settings";
const SUBSCRIBERS_KEY = "subscribers";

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
    // Public GET: serve uploaded video blob separately so articles list stays fast
    if (req.method === "GET" && action === "video") {
      const id = url.searchParams.get("id") || "";
      if (!id) return new Response("Missing video id", { status: 400 });
      const entry = await store.getWithMetadata(`video:${id}`, { type: "arrayBuffer" });
      if (entry === null) return new Response("Video not found", { status: 404 });
      const contentType = entry.metadata?.contentType || "video/mp4";
      return new Response(entry.data, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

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

    // Public POST: subscribe for news alerts (no admin PIN needed)
    if (req.method === "POST" && action === "subscribe") {
      const body = await req.json();
      const contact = String(body?.contact || "").trim();
      const name = String(body?.name || "पाठक").trim();
      const type = String(body?.type || "whatsapp").trim();
      if (!contact || contact.length < 5) {
        return json({ ok: false, error: "कृपया सही WhatsApp नंबर या ईमेल दर्ज करें।" }, 400);
      }
      const subs = (await store.get(SUBSCRIBERS_KEY, { type: "json" })) || [];
      const exists = subs.some(
        (s) => String(s.contact || "").toLowerCase() === contact.toLowerCase()
      );
      if (!exists) {
        const entry = {
          id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          contact,
          type,
          createdAt: new Date().toISOString(),
        };
        subs.unshift(entry);
        await store.setJSON(SUBSCRIBERS_KEY, subs);
        return json({ ok: true, subscriber: entry, alreadySubscribed: false }, 201);
      }
      return json({ ok: true, alreadySubscribed: true });
    }

    // Verify PIN for all write / private admin actions
    const auth = isAuthorized(req);
    if (!auth.ok) {
      return json({ ok: false, error: auth.error }, auth.status);
    }

    // Admin GET: view subscriber list
    if (req.method === "GET" && action === "subscribers") {
      const subscribers = (await store.get(SUBSCRIBERS_KEY, { type: "json" })) || [];
      return json({ ok: true, subscribers });
    }

    // Admin DELETE: remove a subscriber
    if (req.method === "DELETE" && action === "subscriber") {
      const id = url.searchParams.get("id");
      const subs = (await store.get(SUBSCRIBERS_KEY, { type: "json" })) || [];
      const filtered = subs.filter((s) => s.id !== id);
      await store.setJSON(SUBSCRIBERS_KEY, filtered);
      return json({ ok: true, deletedId: id });
    }

    // Admin POST: upload a short video clip (<= 3.5 MB) to separate blob key
    if (req.method === "POST" && action === "upload-video") {
      const body = await req.json();
      const dataUrl = String(body?.dataUrl || "");
      const match = dataUrl.match(/^data:(video\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return json({ ok: false, error: "अमान्य वीडियो फ़ाइल। कृपया MP4/WebM वीडियो चुनें।" }, 400);
      }
      const contentType = match[1];
      const base64 = match[2];
      const binary = Buffer.from(base64, "base64");
      if (binary.byteLength > 3.8 * 1024 * 1024) {
        return json({ ok: false, error: "वीडियो बहुत बड़ा है (अधिकतम ~3.5 MB)। कृपया छोटा क्लिप चुनें या YouTube लिंक पेस्ट करें।" }, 413);
      }
      const videoId = `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await store.set(`video:${videoId}`, binary, { metadata: { contentType } });
      return json({ ok: true, videoId, videoUrl: `/api/news?action=video&id=${videoId}` }, 201);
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
        videoUrl: String(article.videoUrl || "").trim(),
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
