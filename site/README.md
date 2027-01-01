# Vellum landing page

Static page for Vellum. No build step and no dependencies at runtime.
Fonts and logo files live in `assets/` and load locally.

## Preview

```bash
python3 -m http.server 8765 --directory site
```

Open http://localhost:8765/.

## Deploy to GitHub Pages later

GitHub Pages "deploy from a branch" can only publish the repository root or
`/docs`, so publishing this `site/` folder needs the GitHub Actions route:

1. Add a workflow that runs `actions/configure-pages`, uploads `site/` with
   `actions/upload-pages-artifact`, and deploys with `actions/deploy-pages`.
   Trigger it on pushes to `main` that touch `site/**`.
2. In the repository settings, set Pages source to "GitHub Actions".
3. Add an empty `.nojekyll` file in `site/` if assets ever stop loading.

The app icon in `assets/icons/` can serve as the social preview image once a
canonical domain exists. Update the `og:image` URL in `index.html` then.
