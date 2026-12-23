src=open('/tmp/relay-review/no-false-empty/edit1.py').read().split("open(root+'LoadProblem.tsx'")[0]
exec(src)
edit('TrainingBlocksProvider.tsx',[("""    setLoading(true);
    void api.trainingBlocks""","""    // Once known, the blocks stay on screen while they are read again. Going back to "loading"
    // took Home's "Start a block" card away for a moment after every refresh.
    if (!known.current) setLoading(true);
    void api.trainingBlocks""")])
edit('savedSettingsFirst.test.tsx',[("""    await act(async () => copy.answer(blocks('Saved block')));
    expect(container.textContent).toBe('Server block loaded');
  });
});

describe('training preferences'""","""    await act(async () => copy.answer(blocks('Saved block')));
    expect(container.textContent).toBe('Server block loaded');
  });

  it('stay loaded while a refresh reads them again', async () => {
    vi.spyOn(api.trainingBlocks, 'get').mockResolvedValue({ blocks: [] });
    vi.spyOn(api.saved, 'trainingBlocks').mockResolvedValue(null);
    await show(
      <TrainingBlocksProvider>
        <Shown />
      </TrainingBlocksProvider>,
    );
    expect(container.textContent).toBe(' loaded');

    const again = held<TrainingBlocks>();
    vi.mocked(api.trainingBlocks.get).mockReturnValue(again.promise);
    await act(async () => window.dispatchEvent(new Event('training-data-refreshed')));
    // Home's "Start a block" card shows only once they are known, so it must not blink.
    expect(container.textContent).toBe(' loaded');
    await act(async () => again.answer(blocks('Server block')));
    expect(container.textContent).toBe('Server block loaded');
  });
});

describe('training preferences'""")])
