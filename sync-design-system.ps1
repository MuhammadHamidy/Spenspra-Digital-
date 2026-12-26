foreach($a in 'sso','kesiswaan','elearning','perpus','rapor'){ Copy-Item "$PSScriptRoot\design-system.css" "$PSScriptRoot\$a\frontend_fr\src\app\design-system.css" -Force }
