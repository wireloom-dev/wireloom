describe('browser test project', () => {
  it('runs in a real browser with layout', () => {
    const element = document.body.appendChild(document.createElement('div'));
    element.style.width = '40px';
    expect(element.getBoundingClientRect().width).toBe(40);
    element.remove();
  });
});
