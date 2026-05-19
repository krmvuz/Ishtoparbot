#!/usr/bin/env bash
# ============================================================
# GitHub remote setup va push skripti
# Foydalanish:
#   chmod +x scripts/setup-github.sh
#   ./scripts/setup-github.sh <GITHUB_USERNAME> <REPO_NAME> <GITHUB_TOKEN>
#
# Misol:
#   ./scripts/setup-github.sh nosirjon ish-elonlar-bot ghp_xxxxxxxxxxxx
# ============================================================

set -euo pipefail

USERNAME="${1:-}"
REPO="${2:-}"
TOKEN="${3:-}"

if [[ -z "$USERNAME" || -z "$REPO" || -z "$TOKEN" ]]; then
  echo ""
  echo "Foydalanish: $0 <GITHUB_USERNAME> <REPO_NAME> <GITHUB_TOKEN>"
  echo ""
  echo "Misol:"
  echo "  $0 nosirjon ish-elonlar-bot ghp_xxxxxxxxxxxx"
  echo ""
  echo "GitHub token olish: https://github.com/settings/tokens/new"
  echo "  - Kerakli permission: repo (to'liq huquq)"
  exit 1
fi

REMOTE_URL="https://${TOKEN}@github.com/${USERNAME}/${REPO}.git"

echo ""
echo "============================================"
echo " GitHub remote sozlanmoqda..."
echo " Repo: https://github.com/${USERNAME}/${REPO}"
echo "============================================"
echo ""

# Avval mavjud origin ni olib tashlash (agar bo'lsa)
if git remote get-url origin &>/dev/null; then
  echo "Mavjud 'origin' remote o'chirilmoqda..."
  git remote remove origin
fi

# Yangi remote qo'shish
git remote add origin "$REMOTE_URL"
echo "✅ Remote qo'shildi: https://github.com/${USERNAME}/${REPO}"

# Joriy branch nomini aniqlash
BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "main")

# Main branch ga rename (agar boshqa nom bo'lsa)
if [[ "$BRANCH" != "main" ]]; then
  echo "Branch '$BRANCH' dan 'main' ga rename qilinmoqda..."
  git branch -M main
  BRANCH="main"
fi

echo ""
echo "Kodlar GitHub ga push qilinmoqda..."
git push -u origin "$BRANCH" --force

echo ""
echo "============================================"
echo " ✅ Muvaffaqiyatli push qilindi!"
echo " 🔗 https://github.com/${USERNAME}/${REPO}"
echo "============================================"
echo ""
echo "Railway bilan ulash uchun:"
echo "  1. https://railway.app ga kiring"
echo "  2. New Project → Deploy from GitHub repo"
echo "  3. ${USERNAME}/${REPO} ni tanlang"
echo "  4. Environment variables qo'shing (qarang: .env.example)"
echo "  5. PostgreSQL plugin qo'shing (DATABASE_URL avtomatik beriladi)"
echo ""
