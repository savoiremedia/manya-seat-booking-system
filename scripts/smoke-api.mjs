const wrong = await call("/api/admin/login", json("POST", { email: process.env.ADMIN_EMAIL, password: "not-the-password" }));
ok("wrong password 401", wrong.status === 401, String(wrong.status));
const good = await call("/api/admin/login", json("POST", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASS }));
ok("correct password 200", good.status === 200, String(good.status));