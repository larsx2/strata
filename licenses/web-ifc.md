# WebAssembly and generated code notices

## IFC specifications

The generated schema bindings implement [Industry Foundation Classes](https://technical.buildingsmart.org/standards/ifc/ifc-schema-specifications/) by buildingSMART International Limited. The [schema inputs](https://github.com/ThatOpen/engine_web-ifc/tree/43189a7d65cd6e471d3fb674939dd1844ee46ac6/src/schema-generator) are not distributed as EXPRESS documents in Strata. Strata does not change the specifications.

- IFC2x Edition 3 Technical Corrigendum 1, 10 July 2007. Copyright © 1996–2020 buildingSMART International Ltd. All rights reserved. Modeling Support Group of buildingSMART International Ltd., compiled by Thomas Liebich.
- IFC4, 29 October 2017. The [original notice](https://github.com/ThatOpen/engine_web-ifc/blob/43189a7d65cd6e471d3fb674939dd1844ee46ac6/src/schema-generator/IFC4.exp) is reproduced below.
- IFC4X3_ADD2. Copyright © 1996–2026 buildingSMART International Limited. See [buildingSMART’s copyright and software-use terms](https://github.com/buildingSMART/IFC4.x-development/blob/ifc4.3-main/LICENSE.md) and [CC BY-ND 4.0](https://creativecommons.org/licenses/by-nd/4.0/) for the documentation.

```text
Copyright by:
buildingSMART International Limited, 1996-2020

Any technical documentation made available by buildingSMART International Limited
is the copyrighted work of buildingSMART International Limited and is owned by the
buildingSMART International Limited. It may be photocopied, used in software development,
or translated into another computer language without prior written consent from
buildingSMART International Limited provided that full attribution is given.
Prior written consent is required if changes are made to the technical specification.

This material is delivered to you as is and buildingSMART International Limited makes
no warranty of any kind with regard to it, including, but not limited to, the implied
warranties as to its accuracy or fitness for a particular purpose. Any use of the
technical documentation or the information contained therein is at the risk of the user.
Documentation may include technical or other inaccuracies or typographical errors.
buildingSMART International Limited shall not be liable for errors contained therein or
for incidental consequential damages in connection with the furnishing, performance or use
of the material. The information contained in this document is subject to change without notice.

Issue date:
Sunday, October 29, 2017
```

## MIT license

The following notices share the permission and warranty terms below.

- Generated browser helpers: [Vite+](https://github.com/voidzero-dev/vite-plus), Copyright (c) 2026-present, VoidZero Inc.; [Vite](https://github.com/vitejs/vite), Copyright (c) 2019-present, VoidZero Inc. and Vite contributors; [Rolldown](https://github.com/rolldown/rolldown), Copyright (c) 2024-present VoidZero Inc. & Contributors; [esbuild](https://github.com/evanw/esbuild/tree/v0.28.2), Copyright (c) 2020 Evan Wallace.

### web-ifc dependencies

The [native build](https://github.com/ThatOpen/engine_web-ifc/blob/43189a7d65cd6e471d3fb674939dd1844ee46ac6/src/cpp/CMakeLists.txt) and [release workflow](https://github.com/ThatOpen/engine_web-ifc/blob/43189a7d65cd6e471d3fb674939dd1844ee46ac6/.github/workflows/publish.yml) identify the libraries and toolchain used for WebAssembly. The MIT option applies where a choice is offered.

- [fast_float](https://github.com/fastfloat/fast_float/tree/dbeabeeb3e6791cb96994c2a7a084c36e62ccfb2). Copyright (c) 2021 The fast_float authors.
- [GLM](https://github.com/g-truc/glm/tree/8d1fd52e5ab5590e2c81768ace50c72bae28f2ed). Copyright (c) 2005 - G-Truc Creation.
- [spdlog](https://github.com/gabime/spdlog/tree/79524ddd08a4ec981b7fea76afd08ee05f83755d). Copyright (c) 2016 - present, Gabi Melman and spdlog contributors.
- [{fmt}](https://github.com/gabime/spdlog/blob/79524ddd08a4ec981b7fea76afd08ee05f83755d/include/spdlog/fmt/bundled/fmt.license.rst). Copyright (c) 2012 - present, Victor Zverovich and {fmt} contributors. The linked license includes an optional exception for embedded object code.
- [stduuid](https://github.com/mariusbancila/stduuid/tree/3afe7193facd5d674de709fccc44d5055e144d7a) by Marius Bancila. Copyright (c) 2017.
- [unordered_dense](https://github.com/martinus/unordered_dense/tree/7c58a8b7a48e790fe72f6508eb3b46317cbba9d5). Copyright (c) 2022 Martin Leitner-Ankerl.
- [Emscripten 4.0.23](https://github.com/emscripten-core/emscripten/tree/4.0.23). Copyright (c) 2010-2014 Emscripten authors, see [AUTHORS](https://github.com/emscripten-core/emscripten/blob/4.0.23/AUTHORS). Portions of Node.js: Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- [musl libc](https://github.com/emscripten-core/emscripten/blob/4.0.23/system/lib/libc/musl/COPYRIGHT). Copyright © 2005-2020 Rich Felker, et al. The linked notice identifies contributors and additional terms for individual files.

```text
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Additional WebAssembly licenses

### Earcut — ISC

[Mapbox earcut.hpp](https://github.com/mapbox/earcut.hpp/tree/92acda9e2ed96ff1f910cda35de444727e9da7b0)

```text
ISC License

Copyright (c) 2015, Mapbox

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```

### TinyNURBS — BSD-3-Clause

[TinyNURBS, QuimMoya fork](https://github.com/QuimMoya/tinynurbs/tree/47115cd9b6e922b27bbc4ab01fdeac2e9ea597a4)

```text
BSD 3-Clause License

Copyright (c) 2017, Pradeep Kumar Jayaraman
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* Neither the name of the copyright holder nor the names of its
  contributors may be used to endorse or promote products derived from
  this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### Geometric predicates — BSD-3-Clause

[William C. Lenthe’s predicates.h, included in CDT](https://github.com/artem-ogre/CDT/blob/d66c2024ea3d7f06dca22bcbea93a8d5211ef5fb/CDT/include/predicates.h)

```text
Copyright (c) 2019, William C. Lenthe
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### LLVM runtime and algorithms

CDT’s [portable_nth_element.hpp](https://github.com/artem-ogre/CDT/blob/d66c2024ea3d7f06dca22bcbea93a8d5211ef5fb/CDT/LICENSE-LLVM.txt) and Emscripten’s [libc++](https://github.com/emscripten-core/emscripten/blob/4.0.23/system/lib/libcxx/LICENSE.TXT) and [libc++abi](https://github.com/emscripten-core/emscripten/blob/4.0.23/system/lib/libcxxabi/LICENSE.TXT) include LLVM code under Apache-2.0 with LLVM exceptions. The linked texts include the exception for portions embedded in compiled object code.
