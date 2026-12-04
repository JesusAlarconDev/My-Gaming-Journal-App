import { captureUrls, signedUrl } from './signedUrl';

describe('signedUrl', () => {
  // The worked example of https://cloudinary.com/documentation/delivery_url_signatures.
  it('signs as the documentation of Cloudinary does', () => {
    expect(
      signedUrl({
        cloudName: 'demo',
        apiSecret: 'abcd',
        transformation: 'c_fill,w_300,h_250/e_grayscale',
        publicId: 'sample-authenticated.png',
      }),
    ).toBe(
      'https://res.cloudinary.com/demo/image/authenticated/s--iDy_JeBq--/' +
        'c_fill,w_300,h_250/e_grayscale/sample-authenticated.png',
    );
  });

  it('changes the signature when anything it covers changes', () => {
    const base = {
      cloudName: 'demo',
      apiSecret: 'abcd',
      transformation: 'c_fit,w_1',
      publicId: 'a',
    };
    const signature = (input: typeof base) => /s--(.{8})--/.exec(signedUrl(input))?.[1];
    const original = signature(base);
    expect(signature({ ...base, transformation: 'c_fit,w_2' })).not.toBe(original);
    expect(signature({ ...base, publicId: 'b' })).not.toBe(original);
    expect(signature({ ...base, apiSecret: 'efgh' })).not.toBe(original);
  });
});

describe('captureUrls', () => {
  it('answers the frame and the viewer versions of a file in a folder', () => {
    const { url, thumbUrl } = captureUrls('demo', 'abcd', 'game-journal-dev/abc');
    expect(thumbUrl).toMatch(
      /^https:\/\/res\.cloudinary\.com\/demo\/image\/authenticated\/s--[\w-]{8}--\/c_fill,w_800,h_600\/f_auto,q_auto\/game-journal-dev\/abc$/,
    );
    expect(url).toMatch(
      /\/s--[\w-]{8}--\/c_limit,w_2560,h_2560\/f_auto,q_auto\/game-journal-dev\/abc$/,
    );
    expect(url).not.toContain('abcd');
  });
});
