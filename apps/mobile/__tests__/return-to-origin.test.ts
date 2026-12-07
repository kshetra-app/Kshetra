import { returnToOrigin } from '../lib/navigation';

describe('returning from a detail screen', () => {
  it('restores the actual source screen when the app has history', () => {
    const router = { canGoBack: () => true, back: jest.fn(), replace: jest.fn() };
    returnToOrigin(router, '/messages');
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('lands in the owning section when there is no screen to return to', () => {
    const router = { canGoBack: () => false, back: jest.fn(), replace: jest.fn() };
    returnToOrigin(router, '/messages');
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/messages');
  });
});
