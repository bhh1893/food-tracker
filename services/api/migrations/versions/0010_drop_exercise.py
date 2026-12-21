"""Exercise leaves the database: the contract step (ADR 0047).

Permanently deletes every logged Set. Merge only once the `api` that stopped querying these
tables has been live for 7 days: this runs before the new pods start (ADR 0016), so any older
pod would be left querying tables that are gone.

Revision ID: 0010
Revises: 0009
"""

from alembic import op

revision = "0010"
down_revision = "0009"


def upgrade() -> None:
    # Entries first: their foreign key points at exercises. No CASCADE, so anything else that
    # turns out to depend on these tables stops the migration instead of vanishing with them.
    op.execute("DROP TABLE exercise_entries")
    op.execute("DROP TABLE exercises")


def downgrade() -> None:
    """Recreates both tables as 0002 made them, but empty: the rows are gone (ADR 0047)."""
    op.execute(
        """
        CREATE TABLE exercises (
            id uuid PRIMARY KEY DEFAULT uuidv7(),
            user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
            name text NOT NULL CHECK (btrim(name) <> ''),
            archived_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            UNIQUE (id, user_id)
        )
        """
    )
    op.execute("CREATE UNIQUE INDEX exercises_user_name_key ON exercises (user_id, lower(name))")
    op.execute("CREATE INDEX exercises_name_trgm ON exercises USING gin (lower(name) gin_trgm_ops)")
    op.execute(
        """
        CREATE TABLE exercise_entries (
            id uuid PRIMARY KEY DEFAULT uuidv7(),
            user_id uuid NOT NULL,
            exercise_id uuid NOT NULL,
            reps integer NOT NULL CHECK (reps > 0),
            weight_lb numeric CHECK (weight_lb > 0),
            occurred_at timestamptz NOT NULL,
            occurred_tz text NOT NULL,
            day date NOT NULL,
            logged_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            FOREIGN KEY (exercise_id, user_id) REFERENCES exercises (id, user_id)
                ON DELETE RESTRICT
        )
        """
    )
    op.execute(
        "CREATE INDEX exercise_entries_user_day ON exercise_entries (user_id, day, occurred_at, id)"
    )
    op.execute(
        "CREATE INDEX exercise_entries_user_exercise_day "
        "ON exercise_entries (user_id, exercise_id, day, occurred_at, id)"
    )
