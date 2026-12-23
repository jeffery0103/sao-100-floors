# 第 24 層模型參考來源

AI 協助建模。澄與禾恩是本樓層原創角色，沒有官方圖像。服裝與道具的結構參考下列開放授權圖片，以 Blender 腳本重新建模，未把照片用作貼圖，也未重現照片中人物的長相。依[投稿規範](../../CONTRIBUTING.md)，不使用動畫截圖、遊戲素材或未授權作品。

| 模型 | 參考圖片 | 授權 | 採用的特徵 |
| --- | --- | --- | --- |
| 澄 | [Newhaven Fishwife, MET DP140497](https://commons.wikimedia.org/wiki/File:Newhaven_Fishwife_MET_DP140497.jpg)、[DP140500](https://commons.wikimedia.org/wiki/File:Newhaven_Fishwife_MET_DP140500.jpg) | CC0 | 頭巾、領巾結、捲袖白衫、背後短披肩、外層上提的條紋裙 |
| 禾恩 | [Volkstrachten, Meyers Konversations-Lexikon](https://commons.wikimedia.org/wiki/File:Volkstrachten_(Folk_costume)_Page_889_Meyers_grosses_Konversations-Lexikon_-_ein_Nachschlagewerk_des_allgemeinen_Wissens_1908.jpg) | CC0 | 寬邊帽、長外套、背心、淺色馬褲、長靴 |
| 裁判桌 | [Trestle Table, MET 97132](https://commons.wikimedia.org/wiki/File:Trestle_Table_MET_97132.jpg)、[NGA 17970](https://commons.wikimedia.org/wiki/File:Charles_Henning,_Trestle_Table,_c._1939,_NGA_17970.jpg) | CC0 | 切角桌面、波浪側板、貫穿橫檔、單抽屜 |
| 浮標 | [Wooden buoy, Burry Port](https://commons.wikimedia.org/wiki/File:Wooden_buoy_with_an_aviation_connection,_Burry_Port_-_geograph.org.uk_-_3602433.jpg) | CC BY-SA 2.0 | 木桶板與鐵箍的構造 |

主城建築依本樓層自繪的平面與立面圖建模，沒有參考特定建築照片。貼圖由腳本以數值繪製。招牌字形取自 Blender 內附的 Noto Sans CJK（[OFL 1.1](https://openfontlicense.org/)），轉成模型後匯出，未附字型檔。

航簿、墨水瓶、路線圖、終場鐘、繫船柱、攤位、翻牌架與滑輪依本樓層劇情自行設計。主角沿用第 1 層共用的 [player-run.glb](../../docs/demos/floor-001/models/player-run.md)。

## 重建

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_props.py
blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_npcs.py
blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_town.py
```

以 Blender 4.5.18 LTS 產生。重建會覆寫 `docs/demos/floor-024/` 的 props.glb、npc_cheng.glb、npc_hoen.glb 與 town.glb。模型沿用 [CC BY-SA 4.0](../../LICENSE-CONTENT)。
