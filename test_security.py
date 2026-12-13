import sqlite3

API_SECRET = "sk-live-1234567890abcdef"

def login(user):
    conn = sqlite3.connect("db.sqlite")
    return conn.execute(f"SELECT * FROM users WHERE name = '{user}'").fetchall()
