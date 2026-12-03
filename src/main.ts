import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupSwagger } from './shared/infrastructure/documentation/openapi/configuration/swagger.setup.js';
import { GlobalExceptionFilter } from './shared/interfaces/rest/filters/global-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const cfg = app.get(ConfigService);

  app.setGlobalPrefix(cfg.get<string>('app.prefix', 'api/v1')!);
  app.enableCors({
    origin: cfg.get<string[]>('app.corsOrigins', []) as string[],
    credentials: true,
  });
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableShutdownHooks();

  setupSwagger(app);

  const port = cfg.get<number>('app.port', 3000)!;
  const host = cfg.get<string>('app.host', '0.0.0.0')!;
  try {
    await app.listen(port, host);
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code === 'EADDRINUSE') {
      // eslint-disable-next-line no-console
      console.error(
        `Port ${port} on ${host} is already in use by another process. ` +
          `Find it (Get-NetTCPConnection -LocalPort ${port}) or stop the orphaned 'node dist/main' before retrying.`,
      );
      process.exit(1);
    }
    throw e;
  }
}
await bootstrap();