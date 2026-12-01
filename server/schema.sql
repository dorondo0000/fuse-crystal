-- 순위표: 판(board)마다 플레이어(pid)당 최고 기록 한 줄
CREATE TABLE IF NOT EXISTS scores(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board TEXT NOT NULL,          -- 'score'(스코어 어택 전체) 또는 'daily:YYYYMMDD'
  pid TEXT NOT NULL,            -- 브라우저마다 만든 무작위 ID
  nick TEXT NOT NULL,
  score INTEGER NOT NULL,
  best INTEGER NOT NULL,        -- 최고 한방
  chains INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  log TEXT,                     -- 입력 기록(서버 재생 검증용)
  ts INTEGER NOT NULL,
  UNIQUE(board,pid)
);
CREATE INDEX IF NOT EXISTS idx_scores_board_score ON scores(board, score DESC);
