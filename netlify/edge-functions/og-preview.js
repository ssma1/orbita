const PROJECT_ID = "orbita1917";
const VALID_COLLECTIONS = ["posts", "articles", "photo", "video", "music", "books"];
const DEFAULT_IMAGE = "https://res.cloudinary.com/skz6q5pl/image/upload/v1796658320/z5omz0p8c1xmp7vxexez.png";
const BOT_REGEX = /telegrambot|twitterbot|facebookexternalhit|whatsapp|discordbot|vkshare|linkedinbot|yandexbot|googlebot|bingbot|applebot|slackbot|skypeuripreview/i;

function extractField(fields, key) {
    const f = fields?.[key];
    if (!f) return null;
    if (typeof f.stringValue === "string") return f.stringValue;
    if (typeof f.integerValue !== "undefined") return Number(f.integerValue);
    if (f.arrayValue && Array.isArray(f.arrayValue.values)) {
        return f.arrayValue.values
            .map((v) => v.stringValue)
            .filter(Boolean);
    }
    return null;
}

function escapeXml(unsafe) {
    return String(unsafe || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

export default async (request, context) => {
    const url = new URL(request.url);
    const userAgent = request.headers.get("user-agent") || "";

    if (url.pathname.match(/\.(js|css|png|jpg|jpeg|gif|webp|svg|ico|json|woff|woff2|ttf|xml|txt|mp4|mp3|webm)$/i)) {
        return context.next();
    }

    let id = null;
    let collection = null;

    const pathParts = url.pathname.split("/").filter(Boolean);
    if (pathParts.length >= 2 && VALID_COLLECTIONS.includes(pathParts[0])) {
        collection = pathParts[0];
        id = pathParts[1];
    }

    if (!id || !collection) {
        const paramId = url.searchParams.get("id");
        const paramCollection = url.searchParams.get("collection");
        if (paramId && paramCollection && VALID_COLLECTIONS.includes(paramCollection)) {
            id = paramId;
            collection = paramCollection;
        }
    }

    if (!id || !collection || !BOT_REGEX.test(userAgent)) {
        return context.next();
    }

    try {
        const apiUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`;
        const res = await fetch(apiUrl);
        if (!res.ok) {
            return context.next();
        }

        const docJson = await res.json();
        const fields = docJson.fields;
        if (!fields) {
            return context.next();
        }

        const title = extractField(fields, "title") || "МАРКСИСТСКАЯ ИНИЦИАТИВА — Архив";
        let rawText = extractField(fields, "text") || "";
        rawText = rawText
            .replace(/\[img\d+\]/g, "")
            .replace(/<[^>]*>/g, "")
            .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
            .trim();

        const description = rawText.substring(0, 150) + (rawText.length > 150 ? "..." : "");
        const mediaUrl = extractField(fields, "mediaUrl");
        const mediaUrls = extractField(fields, "mediaUrls");
        const imageUrl =
            mediaUrl ||
            (Array.isArray(mediaUrls) && mediaUrls.length > 0 ? mediaUrls[0] : null) ||
            DEFAULT_IMAGE;

        const html = `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <title>${escapeXml(title)} — МАРКСИСТСКАЯ ИНИЦИАТИВА</title>
    <meta name="description" content="${escapeXml(description)}">

    <meta property="og:site_name" content="МАРКСИСТСКАЯ ИНИЦИАТИВА">
    <meta property="og:type" content="article">
    <meta property="og:title" content="${escapeXml(title)}">
    <meta property="og:description" content="${escapeXml(description)}">
    <meta property="og:image" content="${escapeXml(imageUrl)}">
    <meta property="og:image:secure_url" content="${escapeXml(imageUrl)}">
    <meta property="og:url" content="${escapeXml(url.href)}">

    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeXml(title)}">
    <meta name="twitter:description" content="${escapeXml(description)}">
    <meta name="twitter:image" content="${escapeXml(imageUrl)}">
</head>
<body>
    <h1>${escapeXml(title)}</h1>
    <p>${escapeXml(description)}</p>
    <img src="${escapeXml(imageUrl)}" alt="Cover">
</body>
</html>`;

        return new Response(html, {
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "public, max-age=300, s-maxage=300"
            }
        });
    } catch (err) {
        console.error("[OG] Generator Error:", err);
        return context.next();
    }
};
