/**
 * Dependency / package names found in manifests → the display name a builder would put on a proof.
 * Keys are lower-case. Anything not listed is ignored on purpose: a long tail of utility packages
 * would bury the handful of technologies that actually describe the project.
 */
export const TECH_BY_PACKAGE: Record<string, string> = {
  // JavaScript / TypeScript
  react: 'React', 'react-dom': 'React', next: 'Next.js', vue: 'Vue', nuxt: 'Nuxt', svelte: 'Svelte', '@sveltejs/kit': 'SvelteKit',
  '@angular/core': 'Angular', 'solid-js': 'Solid', astro: 'Astro', '@remix-run/react': 'Remix',
  express: 'Express', fastify: 'Fastify', koa: 'Koa', '@nestjs/core': 'NestJS', hono: 'Hono', '@trpc/server': 'tRPC',
  prisma: 'Prisma', '@prisma/client': 'Prisma', typeorm: 'TypeORM', sequelize: 'Sequelize', mongoose: 'MongoDB', 'drizzle-orm': 'Drizzle',
  tailwindcss: 'Tailwind CSS', '@mui/material': 'Material UI', 'styled-components': 'styled-components', sass: 'Sass', 'framer-motion': 'Framer Motion',
  redux: 'Redux', '@reduxjs/toolkit': 'Redux', zustand: 'Zustand', 'react-query': 'React Query', '@tanstack/react-query': 'React Query',
  graphql: 'GraphQL', '@apollo/client': 'GraphQL', 'apollo-server': 'GraphQL', 'socket.io': 'Socket.IO', ws: 'WebSockets',
  jest: 'Jest', vitest: 'Vitest', playwright: 'Playwright', '@playwright/test': 'Playwright', cypress: 'Cypress', mocha: 'Mocha',
  vite: 'Vite', webpack: 'Webpack', typescript: 'TypeScript', electron: 'Electron', 'react-native': 'React Native', expo: 'Expo',
  three: 'Three.js', d3: 'D3', 'chart.js': 'Chart.js', firebase: 'Firebase', '@supabase/supabase-js': 'Supabase', stripe: 'Stripe',
  redis: 'Redis', ioredis: 'Redis', pg: 'PostgreSQL', mysql2: 'MySQL', sqlite3: 'SQLite', 'better-sqlite3': 'SQLite', openai: 'OpenAI', '@anthropic-ai/sdk': 'Anthropic',
  // Python
  django: 'Django', flask: 'Flask', fastapi: 'FastAPI', numpy: 'NumPy', pandas: 'Pandas', 'scikit-learn': 'scikit-learn', scikit_learn: 'scikit-learn',
  tensorflow: 'TensorFlow', torch: 'PyTorch', pytorch: 'PyTorch', keras: 'Keras', 'opencv-python': 'OpenCV', opencv_python: 'OpenCV', matplotlib: 'Matplotlib',
  sqlalchemy: 'SQLAlchemy', celery: 'Celery', pytest: 'Pytest', streamlit: 'Streamlit', langchain: 'LangChain', transformers: 'Hugging Face', scrapy: 'Scrapy',
  // Go / Rust / Ruby / PHP / Java
  'github.com/gin-gonic/gin': 'Gin', 'github.com/gofiber/fiber': 'Fiber', 'github.com/labstack/echo': 'Echo', 'gorm.io/gorm': 'GORM',
  tokio: 'Tokio', 'actix-web': 'Actix', actix_web: 'Actix', axum: 'Axum', serde: 'Serde', rocket: 'Rocket',
  rails: 'Ruby on Rails', sinatra: 'Sinatra', rspec: 'RSpec', 'laravel/framework': 'Laravel', 'symfony/symfony': 'Symfony',
  'spring-boot-starter-web': 'Spring Boot', 'spring-boot-starter': 'Spring Boot', hibernate: 'Hibernate', junit: 'JUnit',
};

/** GitHub's language names are already display names; these few need a nicer label. */
export const LANGUAGE_LABEL: Record<string, string> = { 'Jupyter Notebook': 'Jupyter', SCSS: 'Sass', Dockerfile: 'Docker' };

/** Languages that are noise in a tool list (build glue, markup, config). */
export const IGNORED_LANGUAGES = new Set(['Makefile', 'Batchfile', 'CMake', 'Procfile', 'PowerShell', 'Roff', 'TeX', 'Nix', 'Starlark']);

/** Manifest files worth reading. Fetched only when present in the repository's root listing. */
export const MANIFEST_FILES = ['package.json', 'requirements.txt', 'pyproject.toml', 'go.mod', 'Cargo.toml', 'Gemfile', 'composer.json', 'pom.xml', 'build.gradle', 'Dockerfile', 'docker-compose.yml'] as const;
