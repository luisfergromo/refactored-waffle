export default async function handler(req, res) {
    // 1. Solo aceptamos peticiones POST
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Método no permitido' });
    }

    // 2. Extraemos los datos que nos manda tu sitio web (frontend)
    const { urlLarga, keyword } = req.body;

    if (!urlLarga) {
        return res.status(400).json({ error: 'Falta la URL destino' });
    }

    try {
        // 3. Construimos la petición segura hacia YOURLS
        // process.env.YOURLS_SECRET llama al token oculto en Vercel
        const yourlsUrl = new URL('https://ite.so/yourls-api.php');
        yourlsUrl.searchParams.append('signature', process.env.YOURLS_SECRET);
        yourlsUrl.searchParams.append('action', 'shorturl');
        yourlsUrl.searchParams.append('format', 'json');
        yourlsUrl.searchParams.append('url', urlLarga);

        if (keyword) {
            yourlsUrl.searchParams.append('keyword', keyword);
        }

        // 4. Hacemos la llamada a tu instancia en ite.so
        const yourlsResponse = await fetch(yourlsUrl);
        const data = await yourlsResponse.json();

        // 5. Devolvemos la liga corta al frontend
        if (data.shorturl) {
            return res.status(200).json({ shortUrl: data.shorturl });
        } else {
            return res.status(400).json({ error: data.message });
        }

    } catch (error) {
        return res.status(500).json({ error: 'Error al conectar con el servidor de enlaces.' });
    }
}