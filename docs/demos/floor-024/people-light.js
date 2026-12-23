// Keeps people readable in the evening. After dark a face turned away from the lamps gets only the faint sky light, and a
// face turned to them takes on their amber. The scene lights stay as they are: people alone get a low cool fill from the
// side of the viewer and less of the lamp colour. By day the shader skips all of it.
const evening = {value:0};

export const setPeopleLight = amount => { evening.value = amount; };

const fill = `
  if (peopleEvening > 0.) {
    vec3 own = max(diffuseColor.rgb,vec3(.04)), got = outgoingLight/own;
    float power = dot(got,vec3(.3,.55,.15)), least = .23*(.55+.45*max(0.,normal.z));
    got = mix(got,power*vec3(1.03,1.,.95),.45);
    got += vec3(.9,.97,1.12)*(sqrt(power*power+least*least)-power);
    outgoingLight = mix(outgoingLight,got*own,min(1.,peopleEvening));
  }
  #include <opaque_fragment>`;

export function compile(shader) {
  shader.uniforms.peopleEvening = evening;
  shader.fragmentShader = 'uniform float peopleEvening;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',fill);
}

// Monsters have dark coats and no face to light. They get a cool line along their outline, a little of their own colour and
// more of it where it is as bright and warm as their eyes.
const outline = `
  if (peopleEvening > 0.) {
    vec3 own = diffuseColor.rgb;
    float edge = pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.)*(.45+.55*smoothstep(-.4,.6,normal.y));
    float ember = smoothstep(.18,.5,own.r-own.b)*smoothstep(.3,.6,own.r);
    outgoingLight += min(1.,peopleEvening)*(own*(vec3(.09,.11,.15)+1.1*ember)+vec3(.05,.075,.115)*edge);
  }
  #include <opaque_fragment>`;

function compileBeast(shader) {
  shader.uniforms.peopleEvening = evening;
  shader.fragmentShader = 'uniform float peopleEvening;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',outline);
}

export const lightBeast = material => { if (material.isMeshStandardMaterial) material.onBeforeCompile = compileBeast; };

export function lightPeople(root) {
  root.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material.onBeforeCompile = compile; });
}
