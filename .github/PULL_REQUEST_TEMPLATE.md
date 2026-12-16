## Summary
- 

## Security & Architecture Checklist
- [ ] Subprocess invocations strictly use `shell=False` (`run_safe_process`)
- [ ] No raw secrets or tokens can leak into DB rows, API responses, fingerprints, or logs
- [ ] Multi-tenant `user_id` ownership checks are enforced on all queried resources
- [ ] `pytest -c pytest.ini` passes locally
- [ ] `npm --prefix frontend run build` compiles without TypeScript errors
