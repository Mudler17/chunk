FROM nginx:alpine
COPY index.html app.js glass.js /usr/share/nginx/html/
EXPOSE 80
