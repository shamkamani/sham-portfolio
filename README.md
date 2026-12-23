# Sham Kamani portfolio

A static website: plain HTML, CSS and JavaScript. No build step and nothing to install.

- `index.html`: the whole page (content, styles and scripts)
- `points.js`: particle data for the intro phone
- `camera.js`: the live camera preview for the recliner ("Try it in my room")
- `Sham_Kamani_CV.pdf`: the file behind "Download CV". To update it, replace it and keep the name
- `img/`: photos, app screens, certificates, the tab icon (`icon.png`) and the link preview picture (`share.jpg`)

**View it:** open `index.html` in a browser. Fonts load from Google Fonts, so go online to see the right ones.

**Put it online:** upload everything in this folder, keeping the `img` folder as it is.
- Hostinger: File Manager, then `public_html`
- GitHub Pages: push the files to a repository, then Settings, Pages, deploy from the main branch

**Link preview:** the picture LinkedIn and WhatsApp show needs the full site address. `index.html` uses `https://sham-portfolio-two.vercel.app/`. If the site lives somewhere else, change `og:url` and `og:image` near the top of the file.

**Camera preview:** browsers only allow the camera on a secure `https://` address. GitHub Pages has this already; on Hostinger, turn on the free SSL certificate. Nothing is recorded or uploaded. If the camera is blocked, visitors can use a photo of their room instead.
