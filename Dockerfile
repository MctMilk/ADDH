FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache openssh-client

COPY dashboard ./dashboard
COPY hub ./hub
COPY library ./library
COPY README.md ./

EXPOSE 8848

CMD ["node", "dashboard/server.js"]
