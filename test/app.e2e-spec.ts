import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module.js';
import { ConfigService } from '@nestjs/config';
import { setupSwagger } from './../src/shared/infrastructure/documentation/openapi/configuration/swagger.setup.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
  });

  it('/ (GET)', async () => {
    await app.init();
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  async function readOpenApi() {
    const config = app.get(ConfigService);
    const prefix = config.get('app.prefix', 'api/v1');
    const path = config.get('swagger.path', 'api/docs');
    app.setGlobalPrefix(prefix);
    setupSwagger(app);
    await app.init();

    const { body: document } = await request(app.getHttpServer())
      .get(`/${path}-json`)
      .expect(200);
    return { document, prefix };
  }

  it('documents standing updates with a distinct schema for each resource', async () => {
    const { document, prefix } = await readOpenApi();
    const schemas = document.components.schemas;
    const requestSchema = (resource: string) =>
      document.paths[`/${prefix}/${resource}/{id}/standing`].patch.requestBody
        .content['application/json'].schema;

    expect(requestSchema('users')).toEqual({
      $ref: '#/components/schemas/IamStandingUpdateResource',
    });
    expect(requestSchema('communities')).toEqual({
      $ref: '#/components/schemas/CommunityStandingUpdateResource',
    });
    expect(schemas.IamStandingUpdateResource.properties.standing.enum).toEqual([
      'ACTIVE',
      'SUSPENDED',
    ]);
    expect(
      schemas.CommunityStandingUpdateResource.properties.standing.enum,
    ).toEqual(['ACTIVE', 'SUSPENDED', 'ARCHIVED']);
  });

  it('documents distinct delivery responses for notifications and relay', async () => {
    const { document, prefix } = await readOpenApi();
    const responseSchema = (resource: string) =>
      document.paths[`/${prefix}/${resource}`].get.responses['200'].content[
        'application/json'
      ].schema;

    expect(responseSchema('deliveries/{id}')).toEqual({
      $ref: '#/components/schemas/RelayDeliveryStandingResource',
    });
    expect(responseSchema('deliveries/{id}/attempts')).toEqual({
      type: 'array',
      items: { $ref: '#/components/schemas/RelayDeliveryAttemptResource' },
    });
    expect(responseSchema('notifications/dispatches/{id}/standing')).toEqual({
      $ref: '#/components/schemas/DispatchStandingResource',
    });
    expect(responseSchema('notifications/dispatches/{id}/history')).toEqual({
      $ref: '#/components/schemas/DeliveryHistoryResource',
    });
    expect(
      document.components.schemas.DeliveryHistoryResource.properties.attempts,
    ).toEqual({
      type: 'array',
      items: { $ref: '#/components/schemas/DispatchAttemptResource' },
    });
  });

  afterEach(async () => {
    await app?.close();
  });
});
