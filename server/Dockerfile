FROM node:24-alpine

WORKDIR /app

# Create data and uploads directories
RUN mkdir -p data uploads

COPY package*.json ./
RUN npm ci --production

COPY . .

# Seed the database with demo data
RUN node src/db/seed.js

EXPOSE 3001

CMD ["node", "src/index.js"]
