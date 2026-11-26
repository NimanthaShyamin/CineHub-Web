# Cinehub Offshore VPS Deployment Guide
**Production Hardening & Deployment Architecture**

This guide documents the 3-step setup to deploy Cinehub on a fresh offshore VPS running Ubuntu 22.04 / 24.04 or Debian 12 with Docker, Nginx, and automated SSL.

---

## Architecture Overview

```
                      ┌──────────────────────────────────────┐
                      │    Public Internet (Clients / PWA)   │
                      └──────────────────┬───────────────────┘
                                         │ HTTPS (443)
                                         ▼
                      ┌──────────────────────────────────────┐
                      │       Nginx Reverse Proxy & SSL      │
                      │  (Zero-cache .m3u8, 24h cached .ts)  │
                      └──────────────────┬───────────────────┘
                                         │ Port 5000
                                         ▼
                      ┌──────────────────────────────────────┐
                      │    Docker: cinehub-app (Express)     │
                      │   - Static Modular Frontend Assets   │
                      │   - REST API & /api/v1/proxy         │
                      └──────────────────┬───────────────────┘
                                         │
                                         ▼
                      ┌──────────────────────────────────────┐
                      │    Docker: cinehub-mongo (v7.0)      │
                      │      (Auto-fallback to JSON store)   │
                      └──────────────────────────────────────┘
```

---

## Step 1 — Prepare Offshore VPS & Install Docker

SSH into your fresh VPS as root:

```bash
# Update repositories and install essential packages
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git ufw nginx certbot python3-certbot-nginx

# Install Docker & Docker Compose Plugin
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh
sudo systemctl enable --now docker

# Configure UFW Firewall
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

---

## Step 2 — Clone Repository & Launch Docker Stack

```bash
# Clone Cinehub into /var/www/cinehub
git clone https://github.com/YOUR_USERNAME/Cinehub-Website.git /var/www/cinehub
cd /var/www/cinehub

# Create production environment file
cp server/.env.example server/.env

# Edit .env with your secret admin password and custom port
nano server/.env
# PORT=5000
# MONGO_URI=mongodb://cinehub-mongo:27017/cinehub
# ADMIN_DEFAULT_PASSWORD=change_this_strong_admin_password

# Launch MongoDB and Cinehub Express stack in the background
docker compose up -d --build

# Verify running containers
docker compose ps
# Both cinehub-app and cinehub-mongo should show status: Up
```

---

## Step 3 — Configure Nginx Reverse Proxy & Issue Free SSL

```bash
# Copy Cinehub Nginx configuration
sudo cp /var/www/cinehub/nginx/cinehub.conf /etc/nginx/sites-available/cinehub.conf

# Replace YOUR_DOMAIN with your domain (e.g. cinehub.stream)
sudo sed -i 's/YOUR_DOMAIN/yourdomain.com/g' /etc/nginx/sites-available/cinehub.conf

# Enable configuration and test syntax
sudo ln -s /etc/nginx/sites-available/cinehub.conf /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t

# Issue free Let's Encrypt SSL certificate
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# Reload Nginx with new certificate
sudo systemctl restart nginx
```

---

## Verification & Maintenance

- **Home Page**: Open `https://yourdomain.com` in your browser.
- **Admin CMS**: Open `https://yourdomain.com/admin.html` and sign in with your configured admin password.
- **Telemetry Check**: The platform telemetry strip shows Live Titles, Content Split, Total Plays, and Top Title.
- **Docker Logs**: `docker compose logs -f cinehub-app`
- **Restart Stack**: `docker compose restart`
