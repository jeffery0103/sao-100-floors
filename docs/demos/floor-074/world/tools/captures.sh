#!/bin/bash
# Renders the capture set used in docs/. Usage: tools/captures.sh [out]
cd "$(dirname "$0")/.."; O=${1:-${TMPDIR:-/tmp}/f074-captures}; S="python3 tools/shot.py $O --size 1600x900 --q high --fmt png"
$S 01-town-south-gate=-652,2.0,900:-649,5.4,860 02-town-supply-street=-650.6,1.8,874:-648.5,3.2,845 03-town-plaza=-647,3.2,803:-661,8.2,766 04-town-teleport-gate=-651,2.7,791:-640.5,3.3,798.6 05-town-wall-walk=-600,9.6,862:-642,3,798 06-town-garden=-612,2.9,811:-618,1.0,825 07-town-inn-interior=-641.4,1.65,839.6:-649.5,1.3,830 08-town-north-gate=-558,5.8,705:-588,8.2,733 \
 10-hills-windmill=-440,28,222:-396,37.4,268 11-lake=-181,6.6,339:-40,5.5,322 12-lookout=-926,72.6,-79:-944,68.4,-56 20-forest-path=-218,32.1,-241:-300,35,-214 21-forest-ruin=-334,35.8,-428:-336.5,37.6,-452 30-meadow=250,39.8,-560:420,62,-690 31-retreat-camp=214,40.2,-519:190,39.4,-539 32-valley=60,95,-420:420,60,-760 \
 40-labyrinth-court=552,51.7,-750:566,60.5,-785 41-hall-of-paths=575.5,52.9,-798:592,55,-822 42-sunken-colonnade=-346,22.8,-502:-334,25.6,-484 43-floor-encounter=592,251.9,-821:601,259,-854 44-refuge=610,136.7,-827:598,137.5,-847
$S --time dusk 50-dusk-plaza=-647,3.2,803:-661,8.2,766 51-dusk-camp=212,40,-519:190,40,-540
$S --time night 52-night-gate=-650,1.9,898:-650,5,860 53-night-labyrinth=553,51.6,-752:566,60,-785
