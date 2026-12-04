ARG NODE_VERSION=22.19.0
FROM node:${NODE_VERSION}-alpine AS base

WORKDIR /usr/src/app

################################################################################
FROM base AS dev

COPY package.json ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev", "--", "-p", "3000"]

################################################################################
FROM base AS build

ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SSO_LOGIN_URL
ARG NEXT_PUBLIC_SSO_URL
ARG NEXT_PUBLIC_KESISWAAN_API_URL
ARG NEXT_PUBLIC_KESISWAAN_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SSO_LOGIN_URL=$NEXT_PUBLIC_SSO_LOGIN_URL
ENV NEXT_PUBLIC_SSO_URL=$NEXT_PUBLIC_SSO_URL
ENV NEXT_PUBLIC_KESISWAAN_API_URL=$NEXT_PUBLIC_KESISWAAN_API_URL
ENV NEXT_PUBLIC_KESISWAAN_URL=$NEXT_PUBLIC_KESISWAAN_URL

COPY package.json ./
RUN npm install

ARG CACHEBUST=20261205_v1
COPY . .

RUN npm run build

################################################################################
FROM base AS final

ENV NODE_ENV=production

RUN addgroup -g 1001 -S nodejs
RUN adduser -S nextjs -u 1001

COPY --from=build /usr/src/app/public ./public
COPY --from=build --chown=nextjs:nodejs /usr/src/app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /usr/src/app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
