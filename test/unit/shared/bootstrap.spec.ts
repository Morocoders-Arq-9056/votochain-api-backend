import { NestFactory } from '@nestjs/core';
import { setupSwagger } from '../../../src/shared/infrastructure/documentation/openapi/configuration/swagger.setup.js';

vi.mock('../../../src/app.module.js', () => ({ AppModule: class {} }));
vi.mock(
  '../../../src/shared/infrastructure/documentation/openapi/configuration/swagger.setup.js',
  () => ({
    setupSwagger: vi.fn(),
  }),
);

function setup() {
  const settings = new Map<string, string | number>([
    ['app.host', '127.0.0.1'],
    ['app.port', 4300],
  ]);
  const app = {
    get: () => ({
      get: (key: string, fallback: unknown) => settings.get(key) ?? fallback,
    }),
    setGlobalPrefix: vi.fn(),
    enableCors: vi.fn(),
    useGlobalFilters: vi.fn(),
    useGlobalPipes: vi.fn(),
    enableShutdownHooks: vi.fn(),
    listen: vi.fn().mockResolvedValue(undefined),
  };
  vi.spyOn(NestFactory, 'create').mockResolvedValue(
    app as unknown as Awaited<ReturnType<typeof NestFactory.create>>,
  );
  return app;
}

describe('Server startup', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });
  afterEach(() => vi.restoreAllMocks());

  it('listens on the configured host and port after enabling shutdown and documentation', async () => {
    const app = setup();

    await import('../../../src/main.js');

    expect(app.listen).toHaveBeenCalledExactlyOnceWith(4300, '127.0.0.1');
    expect(app.enableShutdownHooks).toHaveBeenCalledBefore(app.listen);
    expect(setupSwagger).toHaveBeenCalledBefore(app.listen);
  });

  it('reports a busy address and exits with code 1', async () => {
    const app = setup();
    app.listen.mockRejectedValue(
      Object.assign(new Error('occupied'), { code: 'EADDRINUSE' }),
    );
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});
    const stopped = new Error('process exited');
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw stopped;
    });

    await expect(import('../../../src/main.js')).rejects.toBe(stopped);

    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
    expect(report).toHaveBeenCalledWith(
      expect.stringContaining('Port 4300 on 127.0.0.1 is already in use'),
    );
  });
});
