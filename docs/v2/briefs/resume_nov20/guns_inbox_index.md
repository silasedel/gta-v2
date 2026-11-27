# Nov 21 gun zips

One line per zip: type | in-game weapon id it replaces or fills | quality note.
Pipeline: tools/v2/weapons/to_blend.py -> Models/Weapons/<Type N - Desc>/ -> weapons.json -> build.sh -> LIB in src/gameplay/gunModels.js.

## In the game now
- shotgun/remington-870-shotgun.zip | shotgun -> shotgun1 (was code-built) | wood-stock pump, textured. DONE
- shotgun/sawed-off-double-barrel-shotgun.zip | sawnoff -> sawnoff1 (was code-built) | textured double barrel. DONE
- revolver/38-special-revolver.zip | revolver -> revolver1 (was code-built) | blued six-inch, textured. DONE
- melee/switchblade.zip | knife -> switchblade1 | black stiletto, textured. DONE

## Next step (not swapped yet)
- pistol/beretta-apx-a1-compact-tactical-green.zip | tacpistol (replace gray h5_grey) | GLB with embedded maps, green frame; best pick for Handgun 5.
- pistol/sig-p210-pistol.zip | tacpistol or a new classic pistol | FBX, textured; good alternate.
- pistol/type-64-compact-pistol.zip | spare compact pistol | .blend, textured.
- rifle/ak-74m-assault-rifle.zip | rifle (replace gray r4_modern) | FBX with AK_* maps; best pick for Rifle 4.
- rifle/qbz-56c-assault-rifle.zip | battlerifle (replace gray r6_battle) or carbine | .blend, textured; short carbine, closest fit for Rifle 6.
- rifle/ak-47-assault-rifle.zip | rifle alternate | not inspected yet.
- throwable/molotov-cocktail (1).zip | molotov | FBX, textured, ~10k tris; best molotov, but the bottle label is a real-looking beer brand: repaint it before use.
- throwable/molotov-cocktail.zip | molotov alternate | DAE (convert with assimp first), textured, ~10k; brand-style label, repaint.
- throwable/molotov-cocktail-with-lighter.zip | molotov alternate | .blend, 53k tris, untextured in preview; skip.
- throwable/glass-bottle.zip | bottle | FBX, no textures, 24k tris; needs a glass material and a decimate.
- melee/m9-bayonet-knife.zip | knife alternate or new bayonet | not inspected.
- melee/machete.zip | new machete id | not inspected; preferred over the two below.
- melee/ps1-style-machete.zip | machete (low-poly) | stylized, probably off-style.
- melee/machete-farcry-3.zip | skip | game-branded name.
- melee/ellies-switchblade.zip | skip | named after a game character.
- melee/knife.zip, melee/knife (1).zip | knife alternates | not inspected.
- melee/utility-knife.zip | prop or melee filler | not inspected.
- revolver/revolver.zip | revolver alternate | FBX, textured; spare.
- shotgun/remington-pump-action-shotgun.zip | shotgun alternate | second 870; spare.
- shotgun/sawed-off-double-barrel-shotgun-low-poly.zip | sawnoff LOD or spare | 2.2k tris.

Empty folders (nothing received yet): smg, sniper, lmg.
