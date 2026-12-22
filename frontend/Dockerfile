FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S clientsphere && adduser -S clientsphere -G clientsphere
COPY --from=builder /app/.next/standalone ./ 2>/dev/null || true
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public 2>/dev/null || true
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
USER clientsphere
EXPOSE 3000
CMD ["npm", "start"]
