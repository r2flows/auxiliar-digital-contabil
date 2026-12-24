FROM caddy:2.8.4-alpine
COPY index.html /srv/index.html
# Railway inyecta $PORT; 8080 como valor por defecto local
CMD ["sh", "-c", "caddy file-server --root /srv --listen :${PORT:-8080}"]
