"""Run the end-to-end demo (same as ``python -m recommendation_engine``).

python scripts/run_demo.py [--request path.json] [--json] [--demo-set]
"""

from recommendation_engine.demo import main

if __name__ == "__main__":
    raise SystemExit(main())
