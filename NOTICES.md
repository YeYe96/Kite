# Provenance

The grid, shadow projection and WebGL buffer handling were adapted from the authors' internal Kite portrait runtime. The public example uses a standalone rig. The source tree and compiled runtime include no external character SDK, original production footage, third-party characters or audio tracks.

The Robin atlas, six-pose reference sheet and expression sheet were created for this example with OpenAI image generation. The layered portrait texture packs cropped and masked regions from the Robin atlas and expression sheet for the independent face, eye and neck meshes. The [prompts](examples/robin/PROMPT.md) accompany the original drawings. The example artwork, playground screenshots and release demo video are included under the repository's MIT terms to the extent of the contributors' rights.

The build uses esbuild and the optional browser tests use Playwright Core. Both are development dependencies and retain their respective licenses. This archive excludes installed packages and browser binaries.
