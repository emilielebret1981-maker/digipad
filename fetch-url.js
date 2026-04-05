// api/fetch-url.js
// Fonction serverless Vercel — fetche une URL et retourne le texte extrait

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const { url, type } = req.body;

  if (!url || !url.startsWith('http')) {
    return res.status(400).json({ error: 'URL invalide' });
  }

  // Images et vidéos : pas de contenu textuel à extraire
  if (type === 'image') {
    return res.status(200).json({ content: '[Image — contenu visuel non extractible en texte]' });
  }
  if (type === 'video') {
    return res.status(200).json({ content: `[Vidéo — URL : ${url}\nConsultez directement la vidéo pour son contenu.]` });
  }

  try {
    // Fetch avec timeout de 15 secondes
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DigipadBot/1.0; educational tool)',
        'Accept': 'text/html,application/xhtml+xml,application/pdf,*/*',
        'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
      },
      redirect: 'follow',
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return res.status(200).json({
        content: `[Erreur HTTP ${response.status} — URL inaccessible : ${url}]`
      });
    }

    const contentType = response.headers.get('content-type') || '';
    let content = '';

    if (contentType.includes('application/pdf') || url.toLowerCase().endsWith('.pdf')) {
      // PDF : on retourne une note (extraction PDF nécessite librairie lourde)
      content = `[PDF — ${url}\nLe contenu de ce PDF n'est pas extractible automatiquement. Résumez-le manuellement si nécessaire.]`;
    } else if (contentType.includes('text/html') || contentType.includes('text/plain')) {
      const html = await response.text();
      content = extractTextFromHtml(html, url);
    } else {
      content = `[Format non supporté (${contentType}) — ${url}]`;
    }

    return res.status(200).json({ content });

  } catch (err) {
    if (err.name === 'AbortError') {
      return res.status(200).json({ content: `[Timeout — la page met trop de temps à répondre : ${url}]` });
    }
    return res.status(200).json({ content: `[Erreur de connexion — ${url} : ${err.message}]` });
  }
}

function extractTextFromHtml(html, url) {
  // Suppression des balises script, style, nav, etc.
  let text = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<aside[^>]*>[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<form[^>]*>[\s\S]*?<\/form>/gi, ' ')
    .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, ' ');

  // Extraction du titre
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/<[^>]*>/g, '').trim() : '';

  // Conversion des balises de structure en sauts de ligne
  text = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/td>/gi, ' | ')
    .replace(/<\/th>/gi, ' | ');

  // Suppression de toutes les balises HTML restantes
  text = text.replace(/<[^>]+>/g, ' ');

  // Décodage des entités HTML communes
  text = text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&eacute;/g, 'é')
    .replace(/&egrave;/g, 'è')
    .replace(/&agrave;/g, 'à')
    .replace(/&ccedil;/g, 'ç')
    .replace(/&ecirc;/g, 'ê')
    .replace(/&hellip;/g, '…')
    .replace(/&#\d+;/g, ' ');

  // Nettoyage des espaces et lignes vides excessives
  text = text
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Cap à 8000 caractères pour éviter les fichiers trop volumineux
  if (text.length > 8000) {
    text = text.substring(0, 8000) + '\n[… contenu tronqué à 8000 caractères]';
  }

  if (!text || text.length < 50) {
    return `[Contenu vide ou non extractible — ${url}]`;
  }

  return (title ? `Titre : ${title}\n\n` : '') + text;
}
