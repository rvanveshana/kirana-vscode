# KiranaLang VS Code Extension Changelog

Automatically generated from Git release tags and commits on every extension package build.
## Unreleased (2026-12-29)

### Features

- **debugger**: add PyCharm-style DAP scopes, expandable objects, live edit, and VS Code inline values ([`d571768`](https://github.com/rvanveshana/kiranalang/commit/d5717689a229b8b8389de4224a72a854f79cbace))

### Bug Fixes

- **parser,lsp,playground**: support Pythonic lambda syntax, fix LSP diagnostic UAF, and refresh playground WASM ([`eea4a58`](https://github.com/rvanveshana/kiranalang/commit/eea4a58a9d9158afd4067ab4a02ac3e21e15099c))
- **aot**: use unique loop end/step/discard identifiers for nested for-range loops ([`9fcefe8`](https://github.com/rvanveshana/kiranalang/commit/9fcefe86651b3dce116150e60e78cc839d44b727))

## [v0.5.5](https://github.com/rvanveshana/kiranalang/releases/tag/v0.5.5) (2026-12-29)

### Features

- **docs**: add AOT sys.argv support, refresh showcase website with llms.txt, and document FFI v2 ([`bf67766`](https://github.com/rvanveshana/kiranalang/commit/bf677665be5d876c6bd3e862f9ffd0c51e4a9d78))
- **ffi**: add 64-bit opaque pointers, C-to-Kirana callbacks, expanded C-ABI signatures, and native linking ([`a0a37e4`](https://github.com/rvanveshana/kiranalang/commit/a0a37e4988b20a9e8530ae6737b432e908191012))
- **phase2**: add AOT heap cleanup and 100% AOT parity for exceptions, with, closures, decorators, http/net, async, and ffi ([`c09c731`](https://github.com/rvanveshana/kiranalang/commit/c09c73125d827b3eb80b78fc427e6f4920d6fde1))
- **phase1**: add operators, expr defaults, named args, namespaces, enum/match, multi-except, and desktop stdlib ([`0b4ec36`](https://github.com/rvanveshana/kiranalang/commit/0b4ec364a0852c6d26f699ada7621b61de1367c1))
- **aot**: support collection loops, conversions, strings, OOP inheritance, clear diagnostics & CI differential tests ([`69fef3d`](https://github.com/rvanveshana/kiranalang/commit/69fef3dfbb0902583a8384022769db6deb41f21b))

### Bug Fixes

- **phase0**: resolve critical VM/AOT bugs, handle leaks, slicing, OOP dispatch, and doc drift ([`ba865ce`](https://github.com/rvanveshana/kiranalang/commit/ba865ce782257dccd8e0b7bfa737b61e1df3c468))
- **vm**: use returned slot from newDict & refresh cold-start/sustained benchmark docs ([`7a26312`](https://github.com/rvanveshana/kiranalang/commit/7a26312eaed438e7ded1dc490dc3ff6bd38111f8))

### Engineering & Tooling

- disable setup-zig cache to prevent Windows FileNotFound test.exe cache flakes ([`0209512`](https://github.com/rvanveshana/kiranalang/commit/020951240b522a267cede9594e996b42dc8258af))

## [v0.5.4](https://github.com/rvanveshana/kiranalang/releases/tag/v0.5.4) (2026-12-28)

### Performance

- **vm**: optimize while loops, compare-branch fusion, tail-call optimization & zero-copy call frames ([`efea3fa`](https://github.com/rvanveshana/kiranalang/commit/efea3fa02fde6afc0ba3c229e0be5344573dc375))
- **vm**: fuse range/list/tuple/set/dict/str loops, direct-threaded dispatch & LSP import diagnostics ([`c0dacb9`](https://github.com/rvanveshana/kiranalang/commit/c0dacb9d42a66777a743ef0995cc13bddc3499c2))

## [v0.5.3](https://github.com/rvanveshana/kiranalang/releases/tag/v0.5.3) (2026-12-28)

### Features

- **playground,docs**: high-contrast selection, elapsed ms, import completions, http & net docs ([`96c0c34`](https://github.com/rvanveshana/kiranalang/commit/96c0c34b094e99045cc22f70682ceb71c4a71338))
- **lsp**: dynamic stdlib/project/class IntelliSense and remove duplicate VS Code completions ([`1106c43`](https://github.com/rvanveshana/kiranalang/commit/1106c4372cecac5e980a4e8149b5bf328f76e92b))
- fix WASM freeing allocator & VM GC, redesign kirana.http & add kirana.net sockets ([`eb07df1`](https://github.com/rvanveshana/kiranalang/commit/eb07df1c325abecfad7bad1f6062b8be46927680))

### Bug Fixes

- enforce generic container types, variadic print, collection formatting, type() names & silent scripts ([`76f2df6`](https://github.com/rvanveshana/kiranalang/commit/76f2df65a91b386a92ffceecc13a165213a4f65f))

## [v0.5.2](https://github.com/rvanveshana/kiranalang/releases/tag/v0.5.2) (2026-12-28)

### Features

- add Pythonic file handling (open/File), real with context managers, and centralize multilingual names ([`84bc397`](https://github.com/rvanveshana/kiranalang/commit/84bc397b82ced9404adf1bcc68d5b6cb6e37c79d))
- **branding**: unify KiranaLang icons across docs, playground, and VS Code Marketplace package ([`7cbc587`](https://github.com/rvanveshana/kiranalang/commit/7cbc587fa59e836ca7dd087fdfae7e94018941a6))
- syntax-aware formatter, direct VS Code format command, and named DAP debug variables ([`420eb96`](https://github.com/rvanveshana/kiranalang/commit/420eb96d2c8b8689c7e41af57bc153f159368351))

### Documentation

- refresh cold-start and sustained ReleaseFast benchmark results ([`46e1194`](https://github.com/rvanveshana/kiranalang/commit/46e1194223baa6f7b74406282ef04cf0f6d797d6))
- redesign documentation from scratch with dedicated Data Types, Comments, Files, and VS Code guides ([`80b6b30`](https://github.com/rvanveshana/kiranalang/commit/80b6b3041c9a37206b371ee3bc456410c36246eb))

## [v0.5.1](https://github.com/rvanveshana/kiranalang/releases/tag/v0.5.1) (2026-12-28)

### Features

- native VS Code DAP line-by-line debugger, AOT tree-shaking, and updated benchmarks ([`9ea4b93`](https://github.com/rvanveshana/kiranalang/commit/9ea4b9331841119ceea9c6aea4a95995e54be85d))
- **vscode**: add toolchain auto-detection, per-project version pinning, and in-editor install/update ([`07a24e1`](https://github.com/rvanveshana/kiranalang/commit/07a24e102fc6232aee5c53e4e6bb181210a93ad6))
- **vscode**: add custom .krn SVG icon, ProcessExecution runner, native formatter, profile-isolated autocomplete, and status bar controls ([`07edcbb`](https://github.com/rvanveshana/kiranalang/commit/07edcbb39ab08c3fdf59626a7c8e892981becc54))
- implement real WASM sleep/clocks and comprehensive kirana.time stdlib ([`35d2de7`](https://github.com/rvanveshana/kiranalang/commit/35d2de7e5497879468b8e2498e63811017c2577b))

### Bug Fixes

- **docs**: make homepage Documentation Sections cards clickable LinkCards ([`382a12a`](https://github.com/rvanveshana/kiranalang/commit/382a12a09a109dc7e6565d10e9fe69b37723d8c0))
- **playground**: use global styles so dynamic status/output class updates keep scrolling and colors ([`f3141b9`](https://github.com/rvanveshana/kiranalang/commit/f3141b9975bf5f1411a77ccbee0877ca0c2ae7aa))

### Documentation

- **vscode**: align toolchain installs to LocalData and update installation & editor docs ([`031fedc`](https://github.com/rvanveshana/kiranalang/commit/031fedc020778ceb03d900fb7aeae80080393edd))

### Engineering & Tooling

- derive 3-digit semver automatically from git release tags for CLI and LSP ([`34e66f9`](https://github.com/rvanveshana/kiranalang/commit/34e66f99e1f7395d1c810e5018ef433c05d76681))

## [v0.5](https://github.com/rvanveshana/kiranalang/releases/tag/v0.5) (2026-12-28)

### Features

- package VS Code .vsix in releases and add bounded rolling output buffer to playground ([`25ca0c8`](https://github.com/rvanveshana/kiranalang/commit/25ca0c81cb44e3b857c617a6031da415e96ac241))
- stream print() live from WASM playground and fix release-tag docs versioning ([`976e726`](https://github.com/rvanveshana/kiranalang/commit/976e726fa6b4b73206645583c68d49ec9b862ed5))
- **playground**: add localStorage persistence, non-blocking Web Worker execution, Stop control, and live status log ([`aea0638`](https://github.com/rvanveshana/kiranalang/commit/aea06387f79bfaf9111e0fd78b264054298bc4f9))

## [v0.4](https://github.com/rvanveshana/kiranalang/releases/tag/v0.4) (2026-12-28)

### Features

- switch CLI and WASM diagnostics to Python-style tracebacks and rich error messages ([`86c0db4`](https://github.com/rvanveshana/kiranalang/commit/86c0db4a2713ea065a3b97498621d0120bc7a84d))
- add full comment support, built-in conversions, and mobile playground upgrades ([`b1250d3`](https://github.com/rvanveshana/kiranalang/commit/b1250d32f1aa47306809cd7f027e8d7452746cef))
- **process,aot**: add zero-shift process streaming, read_until/stderr/close_stdin/is_alive, and AOT --shared string+process exports ([`2fb685c`](https://github.com/rvanveshana/kiranalang/commit/2fb685ced2e5d9b773cfaf6e861998cdb60226e5))

### Bug Fixes

- **aot**: support unit-separator (0x1F) argv splitting for paths with spaces ([`a77e069`](https://github.com/rvanveshana/kiranalang/commit/a77e069b1cb80c4a829f4a76a29790dd0fc7189d))

### Engineering & Tooling

- update CLI regression assertions for Python-style error messages ([`44faf18`](https://github.com/rvanveshana/kiranalang/commit/44faf188dbb6272bfdaf19a8686ea28e964a90a2))

## [v0.3](https://github.com/rvanveshana/kiranalang/releases/tag/v0.3) (2026-12-27)

### Features

- **docs,install**: add install.ps1/install.sh, custom kirana markdown grammar, and update all user docs ([`5950ff1`](https://github.com/rvanveshana/kiranalang/commit/5950ff1eaee70aceacff91e690eb0b1b4463b96b))
- **lsp,vscode**: add Go-to-Def/References/Outline/SignatureHelp and Desktop+Web VS Code extension ([`7e59ad2`](https://github.com/rvanveshana/kiranalang/commit/7e59ad20bdd1f296df2ca59eceb7e889fe942f49))
- **project**: add kirana.json manifest (deps/devDeps), auto stdlib discovery, and specific env vars ([`8e02fa8`](https://github.com/rvanveshana/kiranalang/commit/8e02fa8cc040c1455c8bfd519343e21fff7da03f))
- **diagnostics,playground**: fix parser spans, call-site tracebacks, live WASM linting, and multi-file playground ([`25ed02b`](https://github.com/rvanveshana/kiranalang/commit/25ed02b61d1c37f4289e0f047d37907c3879b585))

### Engineering & Tooling

- **lsp**: extract navigation handlers into lsp_navigation.zig to satisfy 800-line budget ([`c0ee43c`](https://github.com/rvanveshana/kiranalang/commit/c0ee43c80ce45fd930662cff931d66e7ef1bc833))
- make macOS jobs optional across tests, build, and release workflows ([`4949887`](https://github.com/rvanveshana/kiranalang/commit/49498870e36c13cb1f0b34504b304b691d8953e6))

## [v0.2](https://github.com/rvanveshana/kiranalang/releases/tag/v0.2) (2026-12-27)

### Features

- **process,docs**: add kirana.process with read timeouts, multi-channel docs, and SEO-safe versioned docs ([`0b357eb`](https://github.com/rvanveshana/kiranalang/commit/0b357eb5db2e9b6daa924cac97a16115195b8c14))
- **concurrency,wasm**: add multi-core cpu_count, is_cancelled, shared_int/shared_dict, embedded WASM stdlib, and runnable doc examples ([`6234d3d`](https://github.com/rvanveshana/kiranalang/commit/6234d3dffc7e141ba9e0c4993e8b398bc6064a24))
- **aot**: add embedded AOT runtime for lists, dicts, buffers, JSON, and --target wasm ([`1c01298`](https://github.com/rvanveshana/kiranalang/commit/1c0129823a8bc1541985d8e811d18e07c95f89d9))
- **aot**: expand AOT lowering, add VM-vs-AOT differential tests, and update benchmarks ([`98c3080`](https://github.com/rvanveshana/kiranalang/commit/98c308004e66834e04929f56f995564c2b3fdf04))
- **profiles**: split en/kn/knu profiles and fix WASM playground profile selection ([`0cef561`](https://github.com/rvanveshana/kiranalang/commit/0cef5611cd11309393714c83111d52c027c5fbca))
- add GC slot reuse, typed buffers, C-ABI FFI, concurrent  HTTP/TLS, expression decorators, reflection, and release workflow ([`f35251f`](https://github.com/rvanveshana/kiranalang/commit/f35251fc339d22d0518f03b7d764926cf878f099))
- default to English profile, fix LSP/debugger/VM/compiler bugs, and unify docs ([`0587e7e`](https://github.com/rvanveshana/kiranalang/commit/0587e7e6d7a35dcedc9d8e7f34d48b57b7bd614c))

### Bug Fixes

- **ffi**: add Windows dynamic library loader for Zig 0.17 ([`d2cf702`](https://github.com/rvanveshana/kiranalang/commit/d2cf7020d774113b416a04ddcfc22a4d482e0c7f))

### Performance

- **vm**: inline float arithmetic, divide, range loop, and non-cell local fast paths ([`00e0ef3`](https://github.com/rvanveshana/kiranalang/commit/00e0ef3195f82f87aad28b1846abaab9689ccb83))

### Documentation

- overhaul user documentation with dedicated per-module stdlib pages ([`41d00a3`](https://github.com/rvanveshana/kiranalang/commit/41d00a3ecfe4848fa6eb33168abadb96fec0b016))
- enrich all language guides with 62 verified examples and add kirana.files page ([`0e5ac37`](https://github.com/rvanveshana/kiranalang/commit/0e5ac3728e7ccb05e676ad626c2c9ea94703566e))
- add 7/7 benchmarks to README, robots.txt, and Google Search Console verification ([`f06e3eb`](https://github.com/rvanveshana/kiranalang/commit/f06e3ebcaaa4da8031137984667f7e9be8f0011b))
- add design goals, language comparison vs Python/Node/Go/Rust, and --target wasm ([`19c0e6c`](https://github.com/rvanveshana/kiranalang/commit/19c0e6cee0f0b4bc32e1bff53abcf97b255180ff))
- reorganize language documentation, add formal reference and full stdlib API docs ([`f13fdf1`](https://github.com/rvanveshana/kiranalang/commit/f13fdf112ca9249e23617b7296f2748109501c47))

### Engineering & Tooling

- Add projects, modules, and external library guidelines documentation ([`0d92306`](https://github.com/rvanveshana/kiranalang/commit/0d9230613a16cc3d94de45e776c32a72ee5d973b))
- Add kirana build --shared and building/targets documentation ([`f53b6e7`](https://github.com/rvanveshana/kiranalang/commit/f53b6e7d8fcf6a722c008651d3a06ca18bcfe357))
- add sustained in-process benchmark suite across VM, Python, Node, and Go ([`ab5f4e5`](https://github.com/rvanveshana/kiranalang/commit/ab5f4e5ff3bd7e4c96432e18966192cebceba7cf))
- **tests**: consolidate integration test binary and run ReleaseSafe on Ubuntu ([`0e2ced2`](https://github.com/rvanveshana/kiranalang/commit/0e2ced2b7033d4ac9dcf2b65bc86207265fc479d))

## [v0.1](https://github.com/rvanveshana/kiranalang/releases/tag/v0.1) (2026-12-26)

### Features

- **compiler,docs,lsp,vscode**: specific compile errors, 3-column versioned docs, CodeMirror 6 playground, kirana-lsp, and VS Code extension ([`13e83d0`](https://github.com/rvanveshana/kiranalang/commit/13e83d032858ff99fd5d49cf31c8e4f688c2d402))
- add native AOT compiler (beats Go 4/4), full WASM VM playground + GitHub Pages, colorless caller-side async, O(1) string interning, and remove all remaining Ravi references ([`798fb62`](https://github.com/rvanveshana/kiranalang/commit/798fb623d10bb7d73e93611424c9a4dd00966c4d))
- add native AOT compiler (beats Go 4/4), full WASM VM playground + GitHub Pages, colorless caller-side async, O(1) string interning, and remove all remaining Ravi references ([`b0b0b22`](https://github.com/rvanveshana/kiranalang/commit/b0b0b2220d8e72520db3b13fdb0acee5ceea0e67))
- **benchmarks**: expand benchmark suite to 9 workloads and highlight results in README ([`ec02fac`](https://github.com/rvanveshana/kiranalang/commit/ec02fac063a8473229bbf875dec97f14409c1bf7))
- **BREAKING** complete KiranaLang rewrite with 3.8x faster VM loop, inline frame locals, kirana.http, kirana.testing, debugger, WASM playground, trilingual parity & benchmarks ([`a8decff`](https://github.com/rvanveshana/kiranalang/commit/a8decfff10ad52f2bcabec505f0afa02974992dc))
- **BREAKING** complete KiranaLang rewrite — remove legacy Ravi, add kirana.http, kirana.testing, debugger, WASM playground, trilingual parity suites & cross-language benchmarks ([`48cb128`](https://github.com/rvanveshana/kiranalang/commit/48cb1283009cba8a8540a056c8b38388682dd772))
- **BREAKING** rebrand to KiranaLang, harden VM/GC, add JS-like async/await, serverless HTTP, and WASM playground ([`0c2c1a4`](https://github.com/rvanveshana/kiranalang/commit/0c2c1a48c8a8ecc9ccc09960f4f48b531e346324))
- **BREAKING** rebrand to KiranaLang, harden VM/GC, add JS-like async/await, serverless HTTP, and WASM playground ([`8ce9f42`](https://github.com/rvanveshana/kiranalang/commit/8ce9f420ec802cd76cc892a149fbb1d1ca7d6061))
- complete Phase 1 diagnostics and DAP foundation ([`60b17aa`](https://github.com/rvanveshana/kiranalang/commit/60b17aa2b1885827704949ca694ace1cd3f387cf))
- **compiler**: make AST pipeline the sole compiler ([`6191182`](https://github.com/rvanveshana/kiranalang/commit/619118226ad0427ed6fc3197dae0aa798cc1c520))

### Bug Fixes

- **compiler,playground,docs**: show exact symbol in compile errors, fix playground clipping, add favicon, and fix /dev/ hero links ([`5c3c9c1`](https://github.com/rvanveshana/kiranalang/commit/5c3c9c1e5f9627f4218655fff7bf2ce504476fa2))
- **docs**: use relative hero links so Playground and Quickstart work under /dev/ and versioned URLs ([`290d657`](https://github.com/rvanveshana/kiranalang/commit/290d657420e438bdfc623e858dc516ace1ed37ba))
- **docs**: remove duplicate /kiranalang base prefix from hero and internal docs links ([`a5dccdd`](https://github.com/rvanveshana/kiranalang/commit/a5dccdd7a5a6faa38bb52207dbd4b599b342f5ef))
- complete AST variadic and keyword argument support ([`bd7e04f`](https://github.com/rvanveshana/kiranalang/commit/bd7e04fbcb03e93362105f82315f91e8e88bfa78))

### Documentation

- **website**: add Astro Starlight documentation site with integrated WASM playground ([`3c5a6a3`](https://github.com/rvanveshana/kiranalang/commit/3c5a6a36d60600bbdc165d814b56f8f12cf3befb))
- consolidate Ravi Kannada handbook and architecture references ([`88ddeb6`](https://github.com/rvanveshana/kiranalang/commit/88ddeb6802049276fa455613069a87b0ef8a318f))

### Engineering & Tooling

- Added author and sponsor ([`dcc9ef8`](https://github.com/rvanveshana/kiranalang/commit/dcc9ef882e2b1fb4dc474ff70efc2f3e0f4d2a4a))
- Improve Ravi task runtime, core libraries, and contributor workflow ([`0f446c5`](https://github.com/rvanveshana/kiranalang/commit/0f446c57bb7939c967a31f544ea442916edfb4ba))
- - Unify checking, compilation, tracing, and execution through one pipeline - Remove compiler fallbacks and unused HIR lowering paths - Resolve modules with isolated names and validated imports - Preserve language profiles and dependency source locations - Reject unknown names through lexical scope analysis - Enforce scalar annotations with runtime type guards - Share integer arithmetic between optimizer and runtime - Preserve arithmetic errors and branch targets during optimization - Preserve string literal contents during formatting - Fix method dispatch, inheritance, constructors, and argument validation - Strengthen bytecode metadata, local, and capture verification - Index managed objects and adapt garbage collection thresholds - Separate runtime allocation from compiler memory - Fix allocation cleanup and propagate memory failures - Add module, CLI, and allocation-failure regressions - Integrate CLI regression checks into CI - Update compiler architecture and validation documentation - Verify Debug, ReleaseSafe, CLI regressions, and executable examples ([`d147fbf`](https://github.com/rvanveshana/kiranalang/commit/d147fbfa3cb1e49518642e6ee1784c84edbe9983))
- Made Ravi Kannada programming language as opensource ([`ea80213`](https://github.com/rvanveshana/kiranalang/commit/ea80213094fcb96b09bfc86ef63a516195b0630a))
- Updated compiler and fixed all issues Now all tests are running ([`435a237`](https://github.com/rvanveshana/kiranalang/commit/435a2379bba6e3d5c651582836c1b2e00a41dbd5))
- Changed string based exceptions to object based exceptions ([`d403d13`](https://github.com/rvanveshana/kiranalang/commit/d403d13f3aa549980423f38c05a345873502cb55))
- Split all tests to meet source max lines ([`0ec8a33`](https://github.com/rvanveshana/kiranalang/commit/0ec8a33b33843e3939a65b08b2d6aa1c5ca9ea27))
- Improved exceptions handling and improved builtin libraries ([`b29ca4f`](https://github.com/rvanveshana/kiranalang/commit/b29ca4fb69b5111a650ab4ffe487794cbfcb2b6c))
- Added README file ([`a7016a1`](https://github.com/rvanveshana/kiranalang/commit/a7016a176d0ca2b3699b948cac0012e7a28c6144))
- Complete Ravi concurrency, class, and control-flow support ([`9233f1b`](https://github.com/rvanveshana/kiranalang/commit/9233f1b081886f530dafc2eb465ea2414cd9b398))
- Adapted many in HIR/MIR ([`b5aaaea`](https://github.com/rvanveshana/kiranalang/commit/b5aaaea37203e83e6494fd2f4a2997ded4c8bed0))
- Adapted HIR/MIR basic features and tests working fine ([`0b4a10f`](https://github.com/rvanveshana/kiranalang/commit/0b4a10f4528cc638bab720359c42b7c171fff42c))
- complete compiler, parser, and VM coordinator extraction Enforce the AST compiler as Ravi’s single production compiler pipeline. Remove the legacy token compiler and obsolete compiler modules. Extract parser statement, simple-statement, and expression handling into focused modules. Keep parser.zig as the public parser coordinator. Extract the VM instruction loop and opcode dispatch into execution.zig. Keep vm.zig focused on lifecycle management, public APIs, debugging, and execution delegation. Add verifier-category, allocation-failure, and deterministic lexer/parser fuzz coverage. Add the generated feature matrix and CI drift validation. Update architecture and progress documentation. Enforce source-size budgets for coordinator modules. Validate formatting, tests, examples, source-size budgets, and whitespace checks. ([`ee3ee81`](https://github.com/rvanveshana/kiranalang/commit/ee3ee8186bec69aab7a1b0ad2cf37ebd05524d74))
- Fixed format issues ([`4fd9ab2`](https://github.com/rvanveshana/kiranalang/commit/4fd9ab23380451bd74eff3109f4de943eb115a9f))
- Fix AST/legacy compiler parity bugs and harden all examples as self-verifying contracts ([`ad05303`](https://github.com/rvanveshana/kiranalang/commit/ad0530384c6ccf6e303985ece13969ed80734122))
- Updated user docs ([`18743f7`](https://github.com/rvanveshana/kiranalang/commit/18743f7d467a4bf2c04ce312cb9886aa8cf2e435))
- 1. Split code to multiple files 2. Updated examples ([`024304d`](https://github.com/rvanveshana/kiranalang/commit/024304d2251082a7547ea2d7aea45f214991ab2c))
- expand AST compiler iteration and control-flow support ([`e4e9705`](https://github.com/rvanveshana/kiranalang/commit/e4e9705fcbf306ac2d8ad07e0d2d6c80e226e354))
- advance compiler migration and establish performance baseline ([`4773ef8`](https://github.com/rvanveshana/kiranalang/commit/4773ef8e07e2b21d2791df17bf0f7de2a7baf6f1))
- Fixed issues ([`2874943`](https://github.com/rvanveshana/kiranalang/commit/287494338d55aa00236c4e6d4382103e68931d39))
- updated language features ([`e0c947f`](https://github.com/rvanveshana/kiranalang/commit/e0c947fb176a4de288bc82613400c3dda879dd3b))
- Updated examples ([`5f4c36d`](https://github.com/rvanveshana/kiranalang/commit/5f4c36de8d10c4a8dea3c74eb8393d0b2fda310b))
- Updated examples ([`45f5841`](https://github.com/rvanveshana/kiranalang/commit/45f5841f02cb238ce80efd70c86e3469b2bdf091))
- Updated parser. Speed up code ([`7ee5641`](https://github.com/rvanveshana/kiranalang/commit/7ee564131deefeb275fad22c83898e4440b6b985))
- Initial version ([`5d773e8`](https://github.com/rvanveshana/kiranalang/commit/5d773e806a9530e36ff766f6b48261336c4d23bc))
