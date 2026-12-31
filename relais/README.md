# Relais GPS de Marco

L'iPhone (Traccar Client) envoie sa position chaque seconde, l'iPad la reçoit aussitôt. Rien n'est enregistré.

Mise en ligne : Cloudflare, Workers, importer le dépôt `polo`, dossier racine `relais`, commande `npx wrangler deploy`.
L'adresse obtenue va dans `src/relais.txt`, sans `https://`, puis `python3 build.py`.
