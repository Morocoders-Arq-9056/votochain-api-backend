// These suites exercise local persistence and HTTP, with no AWS calls at startup.
vi.mock(
  '../src/biometric-identity-verification/infrastructure/matching/rekognition/rekognition-face-collection.service.js',
  () => ({
    RekognitionFaceCollectionService: class {},
  }),
);
